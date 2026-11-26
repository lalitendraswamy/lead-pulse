import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { RevokeReason } from '../common';

/**
 * One refresh token. Tokens of one login session share a `familyId`.
 * Only the SHA-256 hash of the raw token is stored.
 */
@Schema({
  collection: 'refresh_tokens',
  timestamps: { createdAt: true, updatedAt: false },
  strict: 'throw',
})
export class RefreshToken {
  _id: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  familyId: string;

  @Prop({ required: true, unique: true })
  tokenHash: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ required: true })
  familyExpiresAt: Date;

  @Prop({ type: Date, default: null })
  rotatedAt: Date | null;

  @Prop({ type: String, default: null })
  replacedByHash: string | null;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  @Prop({ type: String, enum: [...Object.values(RevokeReason), null], default: null })
  revokeReason: RevokeReason | null;

  @Prop({ type: String, default: '' })
  userAgent: string;

  @Prop({ type: String, default: '' })
  ip: string;

  createdAt: Date;
}

export type RefreshTokenDocument = HydratedDocument<RefreshToken>;
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);

RefreshTokenSchema.index({ userId: 1, revokedAt: 1 });
RefreshTokenSchema.index({ familyId: 1 });
// Whole sessions disappear once their 30-day cap passes.
RefreshTokenSchema.index({ familyExpiresAt: 1 }, { expireAfterSeconds: 0 });
