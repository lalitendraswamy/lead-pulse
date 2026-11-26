import { ReactNode, useEffect } from 'react';
import type { FollowUpStatus, Interest, LeadStage } from '../services/types';
import type { UiError } from '../utils/errors';
import { FOLLOW_UP_STYLE, INTEREST_LABEL, STAGE_LABEL, STAGE_STYLE } from '../utils/labels';
import { relativeFollowUp } from '../utils/dates';

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 p-6 text-sm text-muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
      {label}
    </div>
  );
}

export function ErrorBanner({ error, onRetry }: { error: UiError | null; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium">{error.message}</p>
          {error.requestId && (
            <p className="mt-0.5 text-xs text-red-500">Reference: {error.requestId}</p>
          )}
        </div>
        {onRetry && (
          <button className="btn-secondary !py-1" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white px-6 py-10 text-center">
      <p className="font-medium text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

/**
 * Page wrapper. `fill` pages take exactly the viewport height on large screens: the header and
 * filters stay put and each list scrolls inside its own panel. Other pages (forms, reports) scroll
 * as a normal document.
 */
export function Page({ fill = false, children }: { fill?: boolean; children: ReactNode }) {
  return (
    <div className={fill ? 'flex flex-col gap-4 lg:h-full lg:min-h-0' : 'space-y-4'}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function StageBadge({ stage }: { stage: LeadStage }) {
  return <span className={`chip ${STAGE_STYLE[stage]}`}>{STAGE_LABEL[stage]}</span>;
}

export function FollowUpBadge({ status, date }: { status: FollowUpStatus; date: string | null }) {
  if (status === 'NONE') return null;
  return <span className={`chip ${FOLLOW_UP_STYLE[status]}`}>{relativeFollowUp(date)}</span>;
}

export function InterestChips({ interests }: { interests: Interest[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {interests.map((i) => (
        <span key={i} className="chip bg-slate-100 text-slate-600">
          {INTEREST_LABEL[i]}
        </span>
      ))}
    </div>
  );
}

export function Field({
  label,
  error,
  children,
  hint,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/50 p-4"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[90vh] w-full max-w-md flex-col rounded-xl bg-white shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3">
          <h2 className="font-semibold text-navy-900">{title}</h2>
          <button aria-label="Close" className="text-muted hover:text-ink" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="scroll-area min-h-0 flex-1 p-5">{children}</div>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPage: (p: number) => void;
}) {
  if (total === 0) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-white px-4 py-2 text-sm">
      <span className="text-muted">
        {from}–{to} of {total}
      </span>
      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            className="btn-secondary !py-1"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            Previous
          </button>
          <span className="text-muted">
            Page {page} of {totalPages}
          </span>
          <button
            className="btn-secondary !py-1"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
