import { Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AppException, ErrorCode, RevokeReason, TOKEN_TTL } from '../common';
import { RefreshTokenStore } from './refresh-tokens.repository';

export interface ClientMeta {
  userAgent: string;
  ip: string;
}

export interface IssuedRefreshToken {
  raw: string;
  expiresAt: Date;
  familyId: string;
}

export interface RotationResult extends IssuedRefreshToken {
  userId: string;
}

export const hashToken = (raw: string): string => createHash('sha256').update(raw).digest('hex');

/**
 * Refresh-token lifecycle: issue, rotate on every use, detect reuse, revoke.
 *
 * - Each login starts a family (one device session) capped at 30 days.
 * - Each token lives 7 days from issue (sliding), never past the family cap.
 * - Presenting an already-rotated token means it was copied: every session of that user is revoked.
 */
@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger(RefreshTokenService.name);

  constructor(
    private readonly store: RefreshTokenStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async issue(
    userId: string,
    meta: ClientMeta,
    family?: { familyId: string; familyExpiresAt: Date },
  ): Promise<IssuedRefreshToken> {
    const now = this.now();
    const familyId = family?.familyId ?? randomUUID();
    const familyExpiresAt =
      family?.familyExpiresAt ?? new Date(now.getTime() + TOKEN_TTL.familyMaxSeconds * 1000);
    const raw = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Math.min(now.getTime() + TOKEN_TTL.refreshSeconds * 1000, familyExpiresAt.getTime()),
    );
    await this.store.insert({
      userId,
      familyId,
      tokenHash: hashToken(raw),
      expiresAt,
      familyExpiresAt,
      userAgent: meta.userAgent.slice(0, 300),
      ip: meta.ip.slice(0, 64),
    });
    return { raw, expiresAt, familyId };
  }

  async rotate(raw: string | undefined, meta: ClientMeta): Promise<RotationResult> {
    if (!raw) throw this.invalid();
    const now = this.now();
    const current = await this.store.findByHash(hashToken(raw));
    if (!current) throw this.invalid();

    const userId = current.userId.toString();
    if (current.rotatedAt) {
      const revoked = await this.store.revokeAllForUser(userId, RevokeReason.REUSE_DETECTED, now);
      this.logger.warn(
        { security: 'refresh_token_reuse', userId, familyId: current.familyId, revoked },
        'Rotated refresh token was reused; all sessions revoked',
      );
      throw new AppException(
        ErrorCode.REFRESH_REUSED,
        'This session is no longer valid. Please log in again.',
      );
    }
    if (current.revokedAt) throw this.invalid();
    if (current.expiresAt <= now || current.familyExpiresAt <= now) throw this.invalid();

    const raw2 = randomBytes(32).toString('base64url');
    const won = await this.store.markRotated(current.tokenHash, hashToken(raw2), now);
    // Lost a race with a parallel refresh of the same token: refuse without punishing the user.
    if (!won) throw this.invalid();

    const expiresAt = new Date(
      Math.min(now.getTime() + TOKEN_TTL.refreshSeconds * 1000, current.familyExpiresAt.getTime()),
    );
    await this.store.insert({
      userId,
      familyId: current.familyId,
      tokenHash: hashToken(raw2),
      expiresAt,
      familyExpiresAt: current.familyExpiresAt,
      userAgent: meta.userAgent.slice(0, 300),
      ip: meta.ip.slice(0, 64),
    });
    return { raw: raw2, expiresAt, familyId: current.familyId, userId };
  }

  /** Logout on this device: revokes the token's whole family. Unknown tokens are ignored. */
  async revokeFamilyOf(raw: string | undefined, reason: RevokeReason): Promise<void> {
    if (!raw) return;
    const current = await this.store.findByHash(hashToken(raw));
    if (current) await this.store.revokeFamily(current.familyId, reason, this.now());
  }

  async revokeFamily(familyId: string, reason: RevokeReason): Promise<void> {
    await this.store.revokeFamily(familyId, reason, this.now());
  }

  async revokeAllForUser(userId: string, reason: RevokeReason): Promise<void> {
    await this.store.revokeAllForUser(userId, reason, this.now());
  }

  private invalid(): AppException {
    return new AppException(
      ErrorCode.REFRESH_INVALID,
      'Your session has expired. Please log in again.',
    );
  }
}
