import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { LIMITS, Role, UserStatus } from '../common';

@Schema({ collection: 'users', timestamps: true, strict: 'throw' })
export class User {
  _id: Types.ObjectId;

  @Prop({
    required: true,
    trim: true,
    minlength: LIMITS.userName.min,
    maxlength: LIMITS.userName.max,
  })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true, unique: true })
  email: string;

  /** argon2id hash; never selected unless asked for explicitly. */
  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ required: true, enum: Object.values(Role), default: Role.EMPLOYEE })
  role: Role;

  @Prop({ required: true, enum: Object.values(UserStatus), default: UserStatus.ACTIVE })
  status: UserStatus;

  @Prop({ type: Types.ObjectId, default: null })
  inviteId: Types.ObjectId | null;

  @Prop({ default: false })
  isSeed: boolean;

  @Prop({ type: Date, default: null })
  lastLoginAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);

// Team list and assignee picker filter by role and status, sorted by name.
UserSchema.index({ role: 1, status: 1, name: 1 });
