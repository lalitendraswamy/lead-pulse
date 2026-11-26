import { DragEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ErrorBanner,
  FollowUpBadge,
  InterestChips,
  Page,
  PageHeader,
  Spinner,
} from '../../components/ui';
import { useBoardQuery } from '../../services/api';
import type { Lead, LeadFilters, LeadStage } from '../../services/types';
import { toUiError } from '../../utils/errors';
import { isClosed, STAGE_LABEL } from '../../utils/labels';
import { useDebounced } from '../../utils/useDebounced';
import { LeadFiltersBar } from '../leads/LeadFiltersBar';
import { StageModal } from '../leads/LeadActionsModals';

function Card({ lead }: { lead: Lead }) {
  const draggable = lead.canWork && !isClosed(lead.stage);
  return (
    <Link
      to={`/leads/${lead.id}`}
      draggable={draggable}
      onDragStart={(e) => e.dataTransfer.setData('text/lead-id', lead.id)}
      className={`block rounded-lg border bg-white p-3 shadow-sm hover:border-brand-600 ${
        lead.followUpStatus === 'OVERDUE' ? 'border-red-300' : 'border-line'
      } ${draggable ? 'cursor-grab' : ''}`}
    >
      <p className="font-medium text-navy-900">{lead.businessName}</p>
      <p className="text-xs text-muted">{lead.area}</p>
      <div className="mt-2">
        <InterestChips interests={lead.interests} />
      </div>
      {lead.lastActivity && (
        <p className="mt-2 line-clamp-2 text-xs text-muted">“{lead.lastActivity.summary}”</p>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <FollowUpBadge status={lead.followUpStatus} date={lead.nextFollowUpDate} />
        <span className="truncate text-xs text-muted">
          {lead.assignees.map((a) => a.name.split(' ')[0]).join(', ')}
        </span>
      </div>
    </Link>
  );
}

/** Kanban by stage. Dropping a card opens the stage form (a date or reason may be needed). */
export function BoardPage() {
  const [filters, setFilters] = useState<LeadFilters>({});
  const debounced = useDebounced(filters);
  const { data, isLoading, error, refetch } = useBoardQuery(debounced);
  const [moving, setMoving] = useState<{ lead: Lead; stage: LeadStage } | null>(null);
  const [over, setOver] = useState<LeadStage | null>(null);

  const onDrop = (stage: LeadStage) => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/lead-id');
    const lead = data?.columns.flatMap((c) => c.items).find((l) => l.id === id);
    if (lead && lead.stage !== stage) setMoving({ lead, stage });
  };

  return (
    <Page fill>
      <PageHeader
        title="Board"
        subtitle="Drag a card you're assigned to into another column to change its stage."
      />
      <LeadFiltersBar value={filters} onChange={setFilters} showStage={false} />
      <ErrorBanner error={toUiError(error)} onRetry={refetch} />
      {isLoading && <Spinner />}
      {data && (
        // Columns fill the viewport height; each scrolls on its own and the board scrolls sideways.
        <div className="flex gap-4 overflow-x-auto pb-2 lg:min-h-0 lg:flex-1">
          {data.columns.map((col) => (
            <section
              key={col.stage}
              aria-label={STAGE_LABEL[col.stage]}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col.stage);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={onDrop(col.stage)}
              className={`flex w-72 shrink-0 flex-col rounded-xl p-2 max-lg:max-h-[70vh] lg:min-h-0 ${over === col.stage ? 'bg-brand-100 ring-2 ring-brand-600' : 'bg-slate-100'}`}
            >
              <header className="mb-2 flex shrink-0 items-center justify-between px-2 pt-1">
                <h2 className="text-sm font-semibold text-navy-900">{STAGE_LABEL[col.stage]}</h2>
                <span className="rounded-full bg-white px-2 text-xs font-semibold text-muted">
                  {col.total}
                </span>
              </header>
              <div className="scroll-area min-h-0 flex-1 space-y-2 px-1 pb-1">
                {col.items.map((lead) => (
                  <Card key={lead.id} lead={lead} />
                ))}
                {!col.items.length && (
                  <p className="px-1 py-4 text-center text-xs text-muted">No leads</p>
                )}
              </div>
              {col.total > col.items.length && (
                <Link
                  to="/leads"
                  className="shrink-0 px-2 pt-2 text-xs text-brand-600 hover:underline"
                >
                  +{col.total - col.items.length} more in the Leads list
                </Link>
              )}
            </section>
          ))}
        </div>
      )}
      {moving && (
        <StageModal
          lead={moving.lead}
          initialStage={moving.stage}
          onClose={() => setMoving(null)}
        />
      )}
    </Page>
  );
}
