import { FollowUpStatus } from '../constants/enums';
import {
  addDays,
  followUpStatus,
  isValidDateOnly,
  istMonthRangeUtc,
  todayIst,
  toIstDate,
} from './dates';

describe('dates (IST business day)', () => {
  it('uses the IST calendar day, not UTC', () => {
    // 20:00 UTC on 25 Nov is 01:30 IST on 26 Nov
    expect(toIstDate(new Date('2026-11-25T20:00:00Z'))).toBe('2026-11-26');
    expect(todayIst(new Date('2026-11-25T18:00:00Z'))).toBe('2026-11-25');
  });

  it('classifies follow-ups relative to today', () => {
    const today = '2026-11-26';
    expect(followUpStatus('2026-11-25', false, today)).toBe(FollowUpStatus.OVERDUE);
    expect(followUpStatus('2026-11-26', false, today)).toBe(FollowUpStatus.DUE_TODAY);
    expect(followUpStatus('2026-11-27', false, today)).toBe(FollowUpStatus.UPCOMING);
  });

  it('gives closed leads no follow-up status', () => {
    expect(followUpStatus('2026-11-01', true, '2026-11-26')).toBe(FollowUpStatus.NONE);
    expect(followUpStatus(null, false, '2026-11-26')).toBe(FollowUpStatus.NONE);
  });

  it('validates date-only strings strictly', () => {
    expect(isValidDateOnly('2026-11-26')).toBe(true);
    expect(isValidDateOnly('2026-02-30')).toBe(false);
    expect(isValidDateOnly('26-11-2026')).toBe(false);
  });

  it('adds days across month ends', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-11-26', 7)).toBe('2026-12-03');
  });

  it('computes the IST month range in UTC', () => {
    const { start, end } = istMonthRangeUtc(new Date('2026-11-26T10:00:00Z'));
    expect(start.toISOString()).toBe('2026-10-31T18:30:00.000Z');
    expect(end.toISOString()).toBe('2026-11-30T18:30:00.000Z');
  });
});
