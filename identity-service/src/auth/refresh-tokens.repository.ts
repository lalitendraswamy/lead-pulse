import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { RevokeReason } from '../common';
import { RefreshToken } from './refresh-token.schema';

export interface NewRefreshToken {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  familyExpiresAt: Date;
  userAgent: string;
  ip: string;
}

/** Storage contract for refresh tokens; the rotation logic depends only on this. */
export abstract class RefreshTokenStore {
  abstract insert(token: NewRefreshToken): Promise<void>;
  abstract findByHash(tokenHash: string): Promise<RefreshToken | null>;
  /** Marks a token rotated only if it is still live. Returns false if another request won. */
  abstract markRotated(tokenHash: string, replacedByHash: string, at: Date): Promise<boolean>;
  abstract revokeFamily(familyId: string, reason: RevokeReason, at: Date): Promise<number>;
  abstract revokeAllForUser(userId: string, reason: RevokeReason, at: Date): Promise<number>;
}

@Injectable()
export class RefreshTokensRepository extends RefreshTokenStore {
  constructor(@InjectModel(RefreshToken.name) private readonly model: Model<RefreshToken>) {
    super();
  }

  async insert(token: NewRefreshToken): Promise<void> {
    await this.model.create({ ...token, userId: new Types.ObjectId(token.userId) });
  }

  findByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.model.findOne({ tokenHash }).lean<RefreshToken>().exec();
  }

  async markRotated(tokenHash: string, replacedByHash: string, at: Date): Promise<boolean> {
    const res = await this.model
      .findOneAndUpdate(
        { tokenHash, rotatedAt: null, revokedAt: null },
        { $set: { rotatedAt: at, replacedByHash } },
      )
      .exec();
    return res !== null;
  }

  async revokeFamily(familyId: string, reason: RevokeReason, at: Date): Promise<number> {
    const res = await this.model
      .updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: at, revokeReason: reason } })
      .exec();
    return res.modifiedCount;
  }

  async revokeAllForUser(userId: string, reason: RevokeReason, at: Date): Promise<number> {
    const res = await this.model
      .updateMany(
        { userId: new Types.ObjectId(userId), revokedAt: null },
        { $set: { revokedAt: at, revokeReason: reason } },
      )
      .exec();
    return res.modifiedCount;
  }
}
