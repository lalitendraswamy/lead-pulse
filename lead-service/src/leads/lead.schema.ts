import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ActivityType, Interest, LeadStage, LIMITS } from '../common';

@Schema({ _id: false })
export class UserSnapshot {
  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  /** Display snapshot so lists never need to call identity-service. */
  @Prop({ required: true })
  name: string;
}
export const UserSnapshotSchema = SchemaFactory.createForClass(UserSnapshot);

@Schema({ _id: false })
export class Contact {
  @Prop({
    required: true,
    trim: true,
    minlength: LIMITS.contactName.min,
    maxlength: LIMITS.contactName.max,
  })
  name: string;

  /** Normalised to +91XXXXXXXXXX. */
  @Prop({ type: String, default: null, match: /^\+91[6-9]\d{9}$/ })
  phone: string | null;

  @Prop({ type: String, default: null, lowercase: true, trim: true })
  email: string | null;
}
const ContactSchema = SchemaFactory.createForClass(Contact);

@Schema({ _id: false })
export class LastActivity {
  @Prop({ type: Types.ObjectId, required: true })
  activityId: Types.ObjectId;

  @Prop({ required: true, enum: Object.values(ActivityType) })
  type: ActivityType;

  @Prop({ required: true, maxlength: LIMITS.lastActivitySummary })
  summary: string;

  @Prop({ required: true })
  occurredAt: Date;

  @Prop({ required: true })
  byName: string;
}
const LastActivitySchema = SchemaFactory.createForClass(LastActivity);

@Schema({
  collection: 'leads',
  timestamps: true,
  strict: 'throw',
  optimisticConcurrency: true,
  versionKey: 'version',
})
export class Lead {
  _id: Types.ObjectId;

  @Prop({
    required: true,
    trim: true,
    minlength: LIMITS.businessName.min,
    maxlength: LIMITS.businessName.max,
  })
  businessName: string;

  /** Lower-cased copy for case-insensitive prefix search and name sort. */
  @Prop({ required: true })
  businessNameLower: string;

  @Prop({ required: true, trim: true, minlength: LIMITS.area.min, maxlength: LIMITS.area.max })
  area: string;

  /** Lower-cased, single-spaced copy for filtering and grouping. */
  @Prop({ required: true })
  areaKey: string;

  @Prop({ type: String, default: null, trim: true, maxlength: LIMITS.city.max })
  city: string | null;

  @Prop({ type: ContactSchema, required: true })
  contact: Contact;

  @Prop({
    type: [String],
    enum: Object.values(Interest),
    validate: {
      validator: (v: string[]) =>
        v.length >= LIMITS.interests.min &&
        v.length <= LIMITS.interests.max &&
        new Set(v).size === v.length,
      message: 'interests must have 1-5 unique values',
    },
  })
  interests: Interest[];

  @Prop({ required: true, enum: Object.values(LeadStage), default: LeadStage.NEW_LEAD })
  stage: LeadStage;

  /** True for WON and LOST; kept in sync with `stage` by the service. */
  @Prop({ required: true, default: false })
  isClosed: boolean;

  /** `YYYY-MM-DD` in IST; string order equals date order, so overdue is a plain `<` comparison. */
  @Prop({ type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ })
  nextFollowUpDate: string | null;

  @Prop({ type: String, default: null, maxlength: LIMITS.lostReason.max })
  lostReason: string | null;

  @Prop({ type: Date, default: null })
  closedAt: Date | null;

  @Prop({
    type: [UserSnapshotSchema],
    validate: {
      validator: (v: UserSnapshot[]) =>
        v.length >= LIMITS.assignees.min &&
        v.length <= LIMITS.assignees.max &&
        new Set(v.map((a) => a.userId.toString())).size === v.length,
      message: 'a lead needs 1-10 unique assignees',
    },
  })
  assignees: UserSnapshot[];

  @Prop({ type: UserSnapshotSchema, required: true })
  createdBy: UserSnapshot;

  @Prop({ type: LastActivitySchema, default: null })
  lastActivity: LastActivity | null;

  @Prop({ default: false })
  archived: boolean;

  @Prop({ type: Date, default: null })
  archivedAt: Date | null;

  @Prop({ type: UserSnapshotSchema, default: null })
  archivedBy: UserSnapshot | null;

  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export type LeadDocument = HydratedDocument<Lead>;
export const LeadSchema = SchemaFactory.createForClass(Lead);

// Manager follow-up dashboard: overdue = date < today, due today = date = today.
LeadSchema.index({ archived: 1, isClosed: 1, nextFollowUpDate: 1 });
// Rep follow-up dashboard and "my leads" filter (multikey on assignees).
LeadSchema.index({ 'assignees.userId': 1, archived: 1, isClosed: 1, nextFollowUpDate: 1 });
// Board columns, stage filter and default sort.
LeadSchema.index({ archived: 1, stage: 1, updatedAt: -1 });
// Name sort. Name search is a "contains" regex, which Mongo checks against this index's keys
// (lowercase names) instead of the full documents.
LeadSchema.index({ archived: 1, businessNameLower: 1 });
// Area filter and overview by area.
LeadSchema.index({ archived: 1, areaKey: 1 });
// Interest filter and overview by interest (multikey).
LeadSchema.index({ archived: 1, interests: 1 });
// Won this month.
LeadSchema.index({ stage: 1, closedAt: -1 });
