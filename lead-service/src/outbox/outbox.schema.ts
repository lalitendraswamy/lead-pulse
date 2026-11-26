import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { LeadEvent, LeadEventType } from '../common';

export enum OutboxStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
}

export const OUTBOX_MAX_ATTEMPTS = 10;

/**
 * Transactional outbox: written in the same MongoDB transaction as the lead change it describes,
 * then delivered to activity-service by the dispatcher (at-least-once, idempotent on eventId).
 */
@Schema({
  collection: 'outbox',
  timestamps: { createdAt: true, updatedAt: false },
  strict: 'throw',
})
export class OutboxRecord {
  _id: Types.ObjectId;

  @Prop({ required: true, unique: true })
  eventId: string;

  @Prop({ required: true, enum: Object.values(LeadEventType) })
  type: LeadEventType;

  @Prop({ type: Types.ObjectId, required: true })
  leadId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  payload: LeadEvent;

  @Prop({ required: true, enum: Object.values(OutboxStatus), default: OutboxStatus.PENDING })
  status: OutboxStatus;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ required: true, default: () => new Date() })
  nextAttemptAt: Date;

  @Prop({ type: String, default: null })
  lastError: string | null;

  /** Claim lease: only one dispatcher sends a record at a time. */
  @Prop({ type: Date, default: null })
  lockedUntil: Date | null;

  @Prop({ type: Date, default: null })
  sentAt: Date | null;

  createdAt: Date;
}

export type OutboxDocument = HydratedDocument<OutboxRecord>;
export const OutboxSchema = SchemaFactory.createForClass(OutboxRecord);

OutboxSchema.index({ status: 1, nextAttemptAt: 1 });
// Delivered events clean themselves up after 7 days; PENDING and FAILED stay (sentAt is null).
OutboxSchema.index({ sentAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

/** 2 s, 4 s, 8 s ... capped at 5 minutes. */
export function backoffMs(attempts: number): number {
  return Math.min(2000 * 2 ** Math.max(0, attempts - 1), 5 * 60 * 1000);
}
