import { FollowUpStatus } from '../constants/enums';

export const BUSINESS_TIMEZONE = 'Asia/Kolkata';

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar day in IST as `YYYY-MM-DD`. Follow-up dates are stored in this form. */
export function toIstDate(at: Date): string {
  return dayFormatter.format(at);
}

export function todayIst(now: Date = new Date()): string {
  return toIstDate(now);
}

/** Adds whole days to a `YYYY-MM-DD` string. */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Overdue / due today / upcoming, decided in IST. Closed leads have no follow-up. */
export function followUpStatus(
  nextFollowUpDate: string | null | undefined,
  isClosed: boolean,
  today: string = todayIst(),
): FollowUpStatus {
  if (isClosed || !nextFollowUpDate) return FollowUpStatus.NONE;
  if (nextFollowUpDate < today) return FollowUpStatus.OVERDUE;
  if (nextFollowUpDate === today) return FollowUpStatus.DUE_TODAY;
  return FollowUpStatus.UPCOMING;
}

/** UTC instants for the start and end of the current IST calendar month. */
export function istMonthRangeUtc(now: Date = new Date()): { start: Date; end: Date } {
  const [year, month] = todayIst(now).split('-').map(Number);
  const IST_OFFSET_MS = 330 * 60 * 1000;
  const start = new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS);
  return { start, end };
}
