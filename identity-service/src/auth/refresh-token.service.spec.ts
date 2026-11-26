import { Types } from 'mongoose';
import { AppException, ErrorCode, RevokeReason } from '../common';
import { RefreshToken } from './refresh-token.schema';
import { NewRefreshToken, RefreshTokenStore } from './refresh-tokens.repository';
import { hashToken, RefreshTokenService } from './refresh-token.service';

/** In-memory store with the same semantics as the Mongo repository. */
class MemoryStore extends RefreshTokenStore {
  tokens: RefreshToken[] = [];

  async insert(t: NewRefreshToken): Promise<void> {
    this.tokens.push({
      ...t,
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(t.userId),
      rotatedAt: null,
      replacedByHash: null,
      revokedAt: null,
      revokeReason: null,
      createdAt: new Date(),
    });
  }
  async findByHash(h: string) {
    return this.tokens.find((t) => t.tokenHash === h) ?? null;
  }
  async markRotated(h: string, by: string, at: Date) {
    const t = this.tokens.find((x) => x.tokenHash === h && !x.rotatedAt && !x.revokedAt);
    if (!t) return false;
    t.rotatedAt = at;
    t.replacedByHash = by;
    return true;
  }
  async revokeFamily(familyId: string, reason: RevokeReason, at: Date) {
    const hit = this.tokens.filter((t) => t.familyId === familyId && !t.revokedAt);
    hit.forEach((t) => Object.assign(t, { revokedAt: at, revokeReason: reason }));
    return hit.length;
  }
  async revokeAllForUser(userId: string, reason: RevokeReason, at: Date) {
    const hit = this.tokens.filter((t) => t.userId.toString() === userId && !t.revokedAt);
    hit.forEach((t) => Object.assign(t, { revokedAt: at, revokeReason: reason }));
    return hit.length;
  }
}

const meta = { userAgent: 'jest', ip: '127.0.0.1' };
const userId = new Types.ObjectId().toString();
const DAY = 24 * 60 * 60 * 1000;

async function expectCode(p: Promise<unknown>, code: ErrorCode) {
  await expect(p).rejects.toBeInstanceOf(AppException);
  await p.catch((e: AppException) => expect(e.code).toBe(code));
}

describe('RefreshTokenService', () => {
  let store: MemoryStore;
  let now: Date;
  let service: RefreshTokenService;

  beforeEach(() => {
    store = new MemoryStore();
    now = new Date('2026-11-26T04:00:00Z');
    service = new RefreshTokenService(store, () => now);
  });

  it('stores only the hash of the token', async () => {
    const issued = await service.issue(userId, meta);
    expect(store.tokens[0].tokenHash).toBe(hashToken(issued.raw));
    expect(JSON.stringify(store.tokens)).not.toContain(issued.raw);
  });

  it('rotates: the new token keeps the family and the old one is marked rotated', async () => {
    const first = await service.issue(userId, meta);
    const second = await service.rotate(first.raw, meta);
    expect(second.familyId).toBe(first.familyId);
    expect(second.raw).not.toBe(first.raw);
    expect(store.tokens[0].rotatedAt).toEqual(now);
    expect(store.tokens).toHaveLength(2);
  });

  it('detects reuse of a rotated token and revokes every session of the user', async () => {
    const deviceA = await service.issue(userId, meta);
    await service.issue(userId, meta); // device B
    await service.rotate(deviceA.raw, meta);

    await expectCode(service.rotate(deviceA.raw, meta), ErrorCode.REFRESH_REUSED);
    expect(store.tokens.every((t) => t.revokedAt)).toBe(true);
    expect(store.tokens.filter((t) => t.revokeReason === RevokeReason.REUSE_DETECTED)).toHaveLength(
      3,
    );
  });

  it('rejects unknown, missing, revoked and expired tokens without revoking others', async () => {
    await expectCode(service.rotate(undefined, meta), ErrorCode.REFRESH_INVALID);
    await expectCode(service.rotate('nope', meta), ErrorCode.REFRESH_INVALID);

    const t = await service.issue(userId, meta);
    await service.revokeFamilyOf(t.raw, RevokeReason.LOGOUT);
    await expectCode(service.rotate(t.raw, meta), ErrorCode.REFRESH_INVALID);

    const other = await service.issue(userId, meta);
    now = new Date(now.getTime() + 8 * DAY);
    await expectCode(service.rotate(other.raw, meta), ErrorCode.REFRESH_INVALID);
  });

  it('slides 7 days per refresh but never past the 30-day family cap', async () => {
    let token = await service.issue(userId, meta);
    for (let day = 6; day <= 24; day += 6) {
      now = new Date(now.getTime() + 6 * DAY);
      token = await service.rotate(token.raw, meta);
    }
    const familyCap = store.tokens[0].familyExpiresAt.getTime();
    expect(token.expiresAt.getTime()).toBeLessThanOrEqual(familyCap);
    now = new Date(familyCap + 1000);
    await expectCode(service.rotate(token.raw, meta), ErrorCode.REFRESH_INVALID);
  });

  it('refuses the loser of two parallel refreshes without treating it as theft', async () => {
    const t = await service.issue(userId, meta);
    const original = store.markRotated.bind(store);
    // Simulate another request rotating the token between our read and our write.
    store.markRotated = async (h, by, at) => {
      await original(h, 'someone-else', at);
      return false;
    };
    await expectCode(service.rotate(t.raw, meta), ErrorCode.REFRESH_INVALID);
    expect(store.tokens.some((x) => x.revokeReason === RevokeReason.REUSE_DETECTED)).toBe(false);
  });

  it('logout revokes only the current family', async () => {
    const a = await service.issue(userId, meta);
    const b = await service.issue(userId, meta);
    await service.revokeFamilyOf(a.raw, RevokeReason.LOGOUT);
    expect(store.tokens.find((t) => t.familyId === a.familyId)?.revokedAt).toBeTruthy();
    expect(store.tokens.find((t) => t.familyId === b.familyId)?.revokedAt).toBeNull();
  });
});
