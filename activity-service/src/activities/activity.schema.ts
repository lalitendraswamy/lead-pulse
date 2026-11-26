import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ActivityKind, ActivityMeta, ActivityType, LIMITS } from '../common';

@Schema({ _id: false })
export class ActorSnapshot {
  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  name: string;
}
const ActorSnapshotSchema = SchemaFactory.createForClass(ActorSnapshot);

/** One timeline entry. Append-only: entries are never updated or deleted. */
@Schema({
  collection: 'activities',
  timestamps: { createdAt: true, updatedAt: false },
  strict: 'throw',
})
export class Activity {
  _id: Types.ObjectId;

  /** Lead in lead-service: a reference by id, never joined. */
  @Prop({ type: Types.ObjectId, required: true })
  leadId: Types.ObjectId;

  @Prop({ required: true, enum: Object.values(ActivityKind) })
  kind: ActivityKind;

  @Prop({ required: true, enum: Object.values(ActivityType) })
  type: ActivityType;

  @Prop({ type: String, default: '', maxlength: LIMITS.activitySummary.max })
  summary: string;

  @Prop({ required: true })
  occurredAt: Date;

  @Prop({ type: ActorSnapshotSchema, required: true })
  actor: ActorSnapshot;

  @Prop({ type: Object, default: null })
  meta: ActivityMeta | null;

  @Prop({ type: String, default: null })
  nextFollowUpDateSet: string | null;

  /** Outbox eventId for system entries (`<eventId>:note` for the initial note): makes redelivery a no-op. */
  @Prop({ type: String })
  sourceEventId?: string;

  createdAt: Date;
}

export type ActivityDocument = HydratedDocument<Activity>;
export const ActivitySchema = SchemaFactory.createForClass(Activity);

// Timeline cursor: newest first within a lead.
ActivitySchema.index({ leadId: 1, occurredAt: -1, _id: -1 });
// Idempotent event delivery.
ActivitySchema.index(
  { sourceEventId: 1 },
  { unique: true, partialFilterExpression: { sourceEventId: { $type: 'string' } } },
);
// A user's own activity history.
ActivitySchema.index({ 'actor.userId': 1, occurredAt: -1 });

// Append-only enforcement at the model layer: any update or delete fails loudly.
const blocked = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'findOneAndReplace',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
] as const;
for (const op of blocked) {
  ActivitySchema.pre(op, function () {
    throw new Error(`activities are append-only: ${op} is not allowed`);
  });
}
