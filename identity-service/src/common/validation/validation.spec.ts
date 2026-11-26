import { decodeCursor, encodeCursor, escapeRegex, paged } from './validation';
import { AppException } from '../errors/app.exception';

describe('pagination helpers', () => {
  it('round-trips a timeline cursor', () => {
    const c = { occurredAt: '2026-11-26T06:10:00.000Z', id: '6746a1b2c3d4e5f607182930' };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });

  it('rejects a tampered cursor with a validation error', () => {
    expect(() => decodeCursor('not-a-cursor')).toThrow(AppException);
  });

  it('computes page metadata', () => {
    expect(paged([1, 2], 137, 2, 20).meta).toEqual({
      page: 2,
      limit: 20,
      total: 137,
      totalPages: 7,
    });
    expect(paged([], 0, 1, 20).meta.totalPages).toBe(1);
  });

  it('escapes regex metacharacters in search input', () => {
    expect(new RegExp(`^${escapeRegex('a.b(c')}`).test('a.b(c shop')).toBe(true);
    expect(new RegExp(`^${escapeRegex('a.b')}`).test('axb')).toBe(false);
  });
});
