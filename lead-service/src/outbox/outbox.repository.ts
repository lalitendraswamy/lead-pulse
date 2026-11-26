import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { LeadEvent } from '../common';
import { backoffMs, OUTBOX_MAX_ATTEMPTS, OutboxRecord, OutboxStatus } from './outbox.schema';

const LEASE_MS = 30_000;

@Injectable()
export class OutboxRepository {
  constructor(@InjectModel(OutboxRecord.name) private readonly model: Model<OutboxRecord>) {}

  /** Must be called inside the same transaction as the lead change. */
  async add(event: LeadEvent, session: ClientSession): Promise<void> {
    await this.model.create(
      [
        {
          eventId: event.eventId,
          type: event.type,
          leadId: new Types.ObjectId(event.leadId),
          payload: event,
        },
      ],
      { session },
    );
  }

  /** Atomically leases the next due record, so parallel dispatchers never send the same one twice. */
  claimNext(now: Date): Promise<OutboxRecord | null> {
    return this.model
      .findOneAndUpdate(
        {
          status: OutboxStatus.PENDING,
          nextAttemptAt: { $lte: now },
          $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
        },
        { $set: { lockedUntil: new Date(now.getTime() + LEASE_MS) } },
        { sort: { nextAttemptAt: 1 }, new: true },
      )
      .lean<OutboxRecord>()
      .exec();
  }

  async markSent(id: Types.ObjectId, now: Date): Promise<void> {
    await this.model
      .updateOne(
        { _id: id },
        { $set: { status: OutboxStatus.SENT, sentAt: now, lockedUntil: null, lastError: null } },
      )
      .exec();
  }

  /** Schedules a retry with backoff, or gives up after the maximum number of attempts. */
  async markFailed(record: OutboxRecord, error: string, now: Date): Promise<OutboxStatus> {
    const attempts = record.attempts + 1;
    const status = attempts >= OUTBOX_MAX_ATTEMPTS ? OutboxStatus.FAILED : OutboxStatus.PENDING;
    await this.model
      .updateOne(
        { _id: record._id },
        {
          $set: {
            attempts,
            status,
            lastError: error.slice(0, 500),
            lockedUntil: null,
            nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)),
          },
        },
      )
      .exec();
    return status;
  }

  countPending(): Promise<number> {
    return this.model.countDocuments({ status: OutboxStatus.PENDING }).exec();
  }
}
