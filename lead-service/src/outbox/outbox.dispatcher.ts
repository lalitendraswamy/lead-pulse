import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { Counter, Gauge } from 'prom-client';
import { CONFIG, metricsRegistry } from '../common';
import { ActivityClient } from '../clients/clients';
import { LeadConfig } from '../config/config';
import { OutboxRepository } from './outbox.repository';
import { OutboxStatus } from './outbox.schema';

const pendingGauge = new Gauge({
  name: 'outbox_pending',
  help: 'Outbox events waiting to be delivered',
  registers: [metricsRegistry],
});
const deliveredTotal = new Counter({
  name: 'outbox_delivered_total',
  help: 'Outbox events delivered to activity-service',
  labelNames: ['type'],
  registers: [metricsRegistry],
});
const failedTotal = new Counter({
  name: 'outbox_failed_total',
  help: 'Outbox delivery attempts that failed',
  labelNames: ['type', 'final'],
  registers: [metricsRegistry],
});

/**
 * Polls the outbox and delivers lead events to activity-service.
 * At-least-once: a record is marked SENT only after activity-service confirms; activity-service
 * stores events idempotently by eventId, so a retried delivery never duplicates a timeline entry.
 */
@Injectable()
export class OutboxDispatcher implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OutboxDispatcher.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(CONFIG) private readonly config: LeadConfig,
    private readonly outbox: OutboxRepository,
    private readonly activity: ActivityClient,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.OUTBOX_POLL_MS > 0) {
      this.timer = setInterval(() => void this.tick(), this.config.OUTBOX_POLL_MS);
      this.timer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** One polling round: delivers up to OUTBOX_BATCH_SIZE due events. Safe to call concurrently. */
  async tick(now: () => Date = () => new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let delivered = 0;
    try {
      for (let i = 0; i < this.config.OUTBOX_BATCH_SIZE; i++) {
        const record = await this.outbox.claimNext(now());
        if (!record) break;
        try {
          await this.activity.deliver(record.payload);
          await this.outbox.markSent(record._id, now());
          deliveredTotal.inc({ type: record.type });
          delivered++;
        } catch (err) {
          const message = (err as Error).message;
          const status = await this.outbox.markFailed(record, message, now());
          const final = status === OutboxStatus.FAILED;
          failedTotal.inc({ type: record.type, final: String(final) });
          this.logger[final ? 'error' : 'warn'](
            {
              eventId: record.eventId,
              type: record.type,
              attempts: record.attempts + 1,
              err: message,
            },
            final ? 'Outbox event failed permanently' : 'Outbox delivery failed; will retry',
          );
          // activity-service is probably down: stop this round, retry on the next one.
          break;
        }
      }
      pendingGauge.set(await this.outbox.countPending());
    } catch (err) {
      this.logger.error({ err: (err as Error).message }, 'Outbox polling failed');
    } finally {
      this.running = false;
    }
    return delivered;
  }
}
