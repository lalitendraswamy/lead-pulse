import { FormEvent, useEffect, useRef, useState } from 'react';
import { ErrorBanner, Field, Spinner } from '../../components/ui';
import { useLogActivityMutation, useTimelineInfiniteQuery } from '../../services/api';
import type { Activity, Lead, LoggedActivityType } from '../../services/types';
import { formatDateTime, formatDay, todayIst } from '../../utils/dates';
import { toUiError } from '../../utils/errors';
import { ACTIVITY_LABEL, STAGE_LABEL } from '../../utils/labels';

const TYPES: LoggedActivityType[] = ['CALL', 'MEETING', 'EMAIL', 'WHATSAPP'];

/** Sentence for a system entry, built from its meta. */
export function describeSystem(a: Activity): string {
  const m = a.meta ?? {};
  switch (a.type) {
    case 'CREATED':
      return 'created the lead';
    case 'STAGE_CHANGED':
      if (m.fromStage === m.toStage)
        return `moved the next follow-up to ${formatDay(m.nextFollowUpDate)}`;
      return `moved the stage from ${STAGE_LABEL[m.fromStage!]} to ${STAGE_LABEL[m.toStage!]}${
        m.toStage === 'LOST' && m.lostReason ? ` (reason: ${m.lostReason})` : ''
      }${m.nextFollowUpDate ? `; next follow-up ${formatDay(m.nextFollowUpDate)}` : ''}`;
    case 'REOPENED':
      return `reopened the lead as ${STAGE_LABEL[m.toStage!]}; next follow-up ${formatDay(m.nextFollowUpDate)}`;
    case 'ASSIGNEES_CHANGED': {
      const parts = [];
      if (m.added?.length) parts.push(`assigned ${m.added.map((u) => u.name).join(', ')}`);
      if (m.removed?.length) parts.push(`removed ${m.removed.map((u) => u.name).join(', ')}`);
      return parts.join(' and ') || 'changed the assigned Reps';
    }
    case 'ARCHIVED':
      return 'archived the lead';
    default:
      return ACTIVITY_LABEL[a.type].toLowerCase();
  }
}

export function LogActivityForm({ lead }: { lead: Lead }) {
  const [log, { isLoading, error, data }] = useLogActivityMutation();
  const [type, setType] = useState<LoggedActivityType>('CALL');
  const [summary, setSummary] = useState('');
  const [date, setDate] = useState('');
  const ui = toUiError(error);
  const active = lead.stage !== 'WON' && lead.stage !== 'LOST';

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await log({
      leadId: lead.id,
      type,
      summary,
      ...(date ? { nextFollowUpDate: date } : {}),
    });
    if ('data' in result) {
      setSummary('');
      setDate('');
    }
  };

  return (
    <form className="card shrink-0 space-y-3 p-4" onSubmit={onSubmit}>
      <h3 className="font-semibold text-navy-900">Log activity</h3>
      <ErrorBanner error={ui && !Object.keys(ui.fields).length ? ui : null} />
      {data && data.leadUpdated === false && (
        <p className="text-xs text-amber-700">
          Saved, but the lead summary could not be updated. Refresh in a moment.
        </p>
      )}
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Activity type">
        {TYPES.map((t) => (
          <button
            type="button"
            key={t}
            role="radio"
            aria-checked={type === t}
            className={`chip border px-3 py-1.5 text-sm ${type === t ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-muted'}`}
            onClick={() => setType(t)}
          >
            {ACTIVITY_LABEL[t]}
          </button>
        ))}
      </div>
      <Field label="What was discussed?" error={ui?.fields.summary}>
        <textarea
          className="input min-h-16 resize-y"
          rows={2}
          maxLength={1000}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          required
        />
      </Field>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {active ? (
          <Field label="Next follow-up (optional)" error={ui?.fields.nextFollowUpDate}>
            <input
              className="input !w-44"
              type="date"
              min={todayIst()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-muted xl:inline">
            Entries can't be edited once saved.
          </span>
          <button className="btn-primary" disabled={isLoading || !summary.trim()}>
            {isLoading ? 'Saving…' : 'Add to timeline'}
          </button>
        </div>
      </div>
    </form>
  );
}

/**
 * Stage, assignment and archive entries arrive asynchronously (lead-service's outbox delivers them
 * within ~2 s), so the timeline refetches shortly after the lead's version changes.
 */
export function Timeline({ leadId, leadVersion }: { leadId: string; leadVersion: number }) {
  const [kind, setKind] = useState<'PERSON' | 'SYSTEM' | undefined>();
  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } =
    useTimelineInfiniteQuery({ leadId, kind });
  const firstVersion = useRef(leadVersion);
  useEffect(() => {
    if (leadVersion === firstVersion.current) return;
    const timer = window.setTimeout(() => void refetch(), 2500);
    return () => window.clearTimeout(timer);
  }, [leadVersion, refetch]);
  const items = data?.pages.flatMap((p) => p.data) ?? [];

  // Load older entries automatically when the end of the list scrolls into view.
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = scrollRef.current;
    const target = sentinelRef.current;
    if (!root || !target || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { root, rootMargin: '120px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <section className="card panel lg:flex-1" aria-label="Timeline">
      <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3">
        <h3 className="font-semibold text-navy-900">Timeline</h3>
        <div className="flex gap-1 text-xs">
          {([undefined, 'PERSON', 'SYSTEM'] as const).map((k) => (
            <button
              key={k ?? 'all'}
              className={`chip px-2 py-1 ${kind === k ? 'bg-brand-50 text-brand-700' : 'text-muted'}`}
              onClick={() => setKind(k)}
            >
              {k === 'PERSON' ? 'Interactions' : k === 'SYSTEM' ? 'Changes' : 'All'}
            </button>
          ))}
        </div>
      </div>
      <div ref={scrollRef} className="scroll-area min-h-0 flex-1 px-4 py-3">
        <ErrorBanner error={toUiError(error)} onRetry={refetch} />
        {isLoading && <Spinner />}
        {!isLoading && items.length === 0 && <p className="text-sm text-muted">No activity yet.</p>}
        <ol className="space-y-3">
          {items.map((a) => (
            <li key={a.id} className="flex gap-3">
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.kind === 'PERSON' ? 'bg-brand-600' : 'bg-slate-300'}`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-medium">{a.actor.name}</span>{' '}
                  {a.kind === 'PERSON' ? (
                    <>
                      <span className="chip bg-slate-100 text-slate-600">
                        {ACTIVITY_LABEL[a.type]}
                      </span>
                      <span className="mt-1 block whitespace-pre-wrap text-ink">{a.summary}</span>
                    </>
                  ) : (
                    <span className="text-muted">{describeSystem(a)}</span>
                  )}
                </p>
                <p className="text-xs text-muted">
                  {formatDateTime(a.occurredAt)}
                  {a.nextFollowUpDateSet && ` · next follow-up ${formatDay(a.nextFollowUpDateSet)}`}
                </p>
              </div>
            </li>
          ))}
        </ol>
        {hasNextPage && (
          <div ref={sentinelRef}>
            {/* Fallback for keyboard users and browsers without IntersectionObserver. */}
            <button
              className="btn-secondary mt-4 w-full"
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
            >
              {isFetchingNextPage ? 'Loading…' : 'Load older entries'}
            </button>
          </div>
        )}
        {!hasNextPage && items.length > 0 && (
          <p className="mt-4 text-center text-xs text-muted">Start of the timeline</p>
        )}
      </div>
    </section>
  );
}
