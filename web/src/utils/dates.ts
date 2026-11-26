const istDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today in IST as YYYY-MM-DD: the business day the backend uses for follow-ups. */
export function todayIst(now: Date = new Date()): string {
  return istDay.format(now);
}

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const dayLabel = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const dateTime = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

export function formatDay(day: string | null | undefined): string {
  if (!day) return '—';
  return dayLabel.format(new Date(`${day}T00:00:00Z`));
}

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** "2 days overdue", "Due today", "In 3 days". */
export function relativeFollowUp(day: string | null, today = todayIst()): string {
  if (!day) return 'No follow-up';
  const diff = Math.round(
    (new Date(`${day}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) /
      86_400_000,
  );
  if (diff === 0) return 'Due today';
  if (diff < 0) return `${-diff} day${diff === -1 ? '' : 's'} overdue`;
  return diff === 1 ? 'Tomorrow' : `In ${diff} days`;
}
