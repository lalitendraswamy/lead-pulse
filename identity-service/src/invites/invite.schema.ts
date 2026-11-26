import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { InviteStatus, Role } from '../common';

@Schema({ _id: false })
export class UserRefSnapshot {
  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  name: string;
}
const UserRefSnapshotSchema = SchemaFactory.createForClass(UserRefSnapshot);

/** A role a Manager pre-assigned to an email before that person signs up. */
@Schema({ collection: 'invites', timestamps: true, strict: 'throw' })
export class Invite {
  _id: Types.ObjectId;

  @Prop({ required: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, enum: [Role.SALES_REP, Role.MANAGER] })
  role: Role;

  @Prop({ required: true, enum: Object.values(InviteStatus), default: InviteStatus.PENDING })
  status: InviteStatus;

  @Prop({ type: UserRefSnapshotSchema, required: true })
  invitedBy: UserRefSnapshot;

  @Prop({ type: Types.ObjectId, default: null })
  acceptedUserId: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  acceptedAt: Date | null;

  @Prop({ type: Date, default: null })
  cancelledAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export type InviteDocument = HydratedDocument<Invite>;
export const InviteSchema = SchemaFactory.createForClass(Invite);

// One open invite per email; accepted and cancelled invites stay as history.
InviteSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { status: InviteStatus.PENDING } },
);
InviteSchema.index({ status: 1, createdAt: -1 });
