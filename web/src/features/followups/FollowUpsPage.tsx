import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppSelector } from '../../app/store';
import { EmptyState, ErrorBanner, Page, PageHeader, Spinner } from '../../components/ui';
import { useAssignableUsersQuery, useFollowUpsQuery } from '../../services/api';
import type { FollowUpSection } from '../../services/types';
import { formatDay } from '../../utils/dates';
import { toUiError } from '../../utils/errors';
import { selectRole } from '../auth/authSlice';
import { LeadRow } from '../leads/LeadRow';

function Section({
  title,
  tone,
  section,
  empty,
}: {
  title: string;
  tone: string;
  section: FollowUpSection;
  empty: string;
}) {
  return (
    <section className="card panel" aria-label={title}>
      <header className={`flex shrink-0 items-center justify-between px-4 py-3 ${tone}`}>
        <h2 className="font-semibold">{title}</h2>
        <span className="rounded-full bg-white/70 px-2 text-sm font-semibold">{section.total}</span>
      </header>
      {section.items.length ? (
        <div className="scroll-area min-h-0 flex-1">
          {section.items.map((lead) => (
            <LeadRow key={lead.id} lead={lead} />
          ))}
        </div>
      ) : (
        <p className="px-4 py-6 text-sm text-muted">{empty}</p>
      )}
      {section.total > section.items.length && (
        <p className="shrink-0 border-t border-line px-4 py-2 text-xs text-muted">
          Showing {section.items.length} of {section.total}.{' '}
          <Link to="/leads" className="text-brand-600 hover:underline">
            See all in Leads
          </Link>
        </p>
      )}
    </section>
  );
}

/** "Which prospect do I need to contact next?" Overdue first, then today, then the next 7 days. */
export function FollowUpsPage() {
  const role = useAppSelector(selectRole);
  const [assigneeId, setAssigneeId] = useState('');
  const { data, isLoading, error, refetch } = useFollowUpsQuery({
    assigneeId: assigneeId || undefined,
  });
  const { data: reps } = useAssignableUsersQuery(undefined, { skip: role !== 'MANAGER' });

  const empty = data && !data.overdue.total && !data.dueToday.total && !data.upcoming.total;

  return (
    <Page fill>
      <PageHeader
        title="Follow-ups"
        subtitle={data ? `Today is ${formatDay(data.today)} (IST)` : undefined}
        actions={
          <>
            {role === 'MANAGER' && (
              <select
                className="input !w-48"
                aria-label="Filter by Rep"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
              >
                <option value="">All Reps</option>
                {reps?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
            <Link to="/leads/new" className="btn-primary">
              + New lead
            </Link>
          </>
        }
      />
      <ErrorBanner error={toUiError(error)} onRetry={refetch} />
      {isLoading && <Spinner />}
      {empty && (
        <EmptyState title="Your follow-up queue is empty">
          <Link to="/leads/new" className="text-brand-600 hover:underline">
            Add a lead
          </Link>{' '}
          to start tracking outreach.
        </EmptyState>
      )}
      {data && !empty && (
        // Three side-by-side queues on large screens, each scrolling on its own.
        <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]">
          <Section
            title="Overdue"
            tone="bg-red-50 text-red-700"
            section={data.overdue}
            empty="No overdue follow-ups. Nice work."
          />
          <Section
            title="Due today"
            tone="bg-amber-50 text-amber-800"
            section={data.dueToday}
            empty="Nothing due today."
          />
          <Section
            title="Upcoming (next 7 days)"
            tone="bg-brand-50 text-brand-700"
            section={data.upcoming}
            empty="Nothing scheduled this week."
          />
        </div>
      )}
    </Page>
  );
}
