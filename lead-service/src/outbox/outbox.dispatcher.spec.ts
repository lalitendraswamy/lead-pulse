import { Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { LeadEventType } from '../common';
import { ActivityClient } from '../clients/clients';
import { LeadConfig } from '../config/config';
import { OutboxDispatcher } from './outbox.dispatcher';
import { OutboxRepository } from './outbox.repository';
import { backoffMs, OUTBOX_MAX_ATTEMPTS, OutboxRecord, OutboxStatus } from './outbox.schema';

function record(attempts = 0): OutboxRecord {
  return {
    _id: new Types.ObjectId(),
    eventId: 'e-1',
    type: LeadEventType.STAGE_CHANGED,
    leadId: new Types.ObjectId(),
    payload: {} as never,
    status: OutboxStatus.PENDING,
    attempts,
    nextAttemptAt: new Date(),
    lastError: null,
    lockedUntil: null,
    sentAt: null,
    createdAt: new Date(),
  };
}

describe('outbox', () => {
  beforeAll(() => Logger.overrideLogger(false));

  it('backs off exponentially from 2 s and caps at 5 minutes', () => {
    expect(backoffMs(1)).toBe(2000);
    expect(backoffMs(2)).toBe(4000);
    expect(backoffMs(5)).toBe(32000);
    expect(backoffMs(20)).toBe(300000);
  });

  describe('OutboxDispatcher.tick', () => {
    const config = { OUTBOX_POLL_MS: 0, OUTBOX_BATCH_SIZE: 5 } as LeadConfig;
    let queue: OutboxRecord[];
    let repo: Record<'claimNext' | 'markSent' | 'markFailed' | 'countPending', jest.Mock>;
    let client: { deliver: jest.Mock };
    let dispatcher: OutboxDispatcher;

    beforeEach(() => {
      queue = [record(), record()];
      repo = {
        claimNext: jest.fn(async () => queue.shift() ?? null),
        markSent: jest.fn(async () => undefined),
        markFailed: jest.fn(async (r: OutboxRecord) =>
          r.attempts + 1 >= OUTBOX_MAX_ATTEMPTS ? OutboxStatus.FAILED : OutboxStatus.PENDING,
        ),
        countPending: jest.fn(async () => queue.length),
      };
      client = { deliver: jest.fn(async () => ({})) };
      dispatcher = new OutboxDispatcher(
        config,
        repo as unknown as OutboxRepository,
        client as unknown as ActivityClient,
      );
    });

    it('delivers due events and marks them sent', async () => {
      expect(await dispatcher.tick()).toBe(2);
      expect(repo.markSent).toHaveBeenCalledTimes(2);
      expect(repo.markFailed).not.toHaveBeenCalled();
    });

    it('records a failure, stops the round and leaves the rest for the next tick', async () => {
      client.deliver.mockRejectedValueOnce(new Error('activity-service is down'));
      expect(await dispatcher.tick()).toBe(0);
      expect(repo.markFailed).toHaveBeenCalledTimes(1);
      expect(queue).toHaveLength(1);
    });

    it('does not run two rounds at once', async () => {
      let release!: () => void;
      client.deliver.mockImplementationOnce(() => new Promise((r) => (release = () => r({}))));
      const first = dispatcher.tick();
      expect(await dispatcher.tick()).toBe(0);
      release();
      await first;
    });
  });
});
