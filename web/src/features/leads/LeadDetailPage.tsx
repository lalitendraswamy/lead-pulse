import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppSelector } from '../../app/store';
import {
  ErrorBanner,
  FollowUpBadge,
  InterestChips,
  Page,
  PageHeader,
  Spinner,
  StageBadge,
} from '../../components/ui';
import { useArchiveLeadMutation, useGetLeadQuery } from '../../services/api';
import { formatDateTime, formatDay } from '../../utils/dates';
import { toUiError } from '../../utils/errors';
import { isClosed } from '../../utils/labels';
import { LogActivityForm, Timeline } from '../activities/Timeline';
import { selectRole } from '../auth/authSlice';
import { AssigneesModal, ReopenModal, StageModal } from './LeadActionsModals';

type ModalKind = 'stage' | 'reopen' | 'assignees' | null;

export function LeadDetailPage() {
  const { id } = useParams();
  const role = useAppSelector(selectRole);
  const { data: lead, isLoading, error, refetch } = useGetLeadQuery(id!);
  const [archive, archiveState] = useArchiveLeadMutation();
  const [modal, setModal] = useState<ModalKind>(null);
  const isManager = role === 'MANAGER';

  if (isLoading) return <Spinner />;
  if (error || !lead) return <ErrorBanner error={toUiError(error)} onRetry={refetch} />;

  const closed = isClosed(lead.stage);
  const onArchive = async () => {
    if (
      window.confirm(
        `Archive ${lead.businessName}? It will disappear from lists, the board and follow-ups.`,
      )
    ) {
      await archive({ id: lead.id, version: lead.version });
    }
  };

  return (
    <Page fill>
      <p className="-mb-2 shrink-0 text-sm text-muted">
        <Link to="/leads" className="hover:underline">
          Leads
        </Link>{' '}
        / {lead.businessName}
      </p>
      <PageHeader
        title={lead.businessName}
        subtitle={[lead.area, lead.city].filter(Boolean).join(', ')}
        actions={
          <>
            {lead.canWork && !closed && (
              <button className="btn-primary" onClick={() => setModal('stage')}>
                Change stage
              </button>
            )}
            {lead.canWork && (
              <Link to={`/leads/${lead.id}/edit`} className="btn-secondary">
                Edit
              </Link>
            )}
            {isManager && closed && !lead.archived && (
              <button className="btn-primary" onClick={() => setModal('reopen')}>
                Reopen
              </button>
            )}
            {isManager && !lead.archived && (
              <button className="btn-danger" onClick={onArchive} disabled={archiveState.isLoading}>
                Archive
              </button>
            )}
          </>
        }
      />
      <ErrorBanner error={toUiError(archiveState.error)} />

      {!lead.canWork && (
        <div className="shrink-0 rounded-lg border border-line bg-white px-4 py-3 text-sm text-muted">
          {lead.archived
            ? 'This lead is archived and read-only.'
            : 'You can view this lead, but only its assigned Reps or a Manager can change it.'}
        </div>
      )}

      {/* Two independent columns: lead facts on the left, the composer and timeline on the right. */}
      <div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]">
        <div className="space-y-6 lg:scroll-area lg:pr-1">
          <section className="card space-y-4 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StageBadge stage={lead.stage} />
              <FollowUpBadge status={lead.followUpStatus} date={lead.nextFollowUpDate} />
            </div>
            <dl className="grid grid-cols-3 gap-y-2 text-sm">
              <dt className="text-muted">Next follow-up</dt>
              <dd className="col-span-2">{closed ? '—' : formatDay(lead.nextFollowUpDate)}</dd>
              {lead.stage === 'LOST' && lead.lostReason && (
                <>
                  <dt className="text-muted">Lost because</dt>
                  <dd className="col-span-2">{lead.lostReason}</dd>
                </>
              )}
              <dt className="text-muted">Contact</dt>
              <dd className="col-span-2">{lead.contact.name}</dd>
              <dt className="text-muted">Phone</dt>
              <dd className="col-span-2">
                {lead.contact.phone ? (
                  <a className="text-brand-600 hover:underline" href={`tel:${lead.contact.phone}`}>
                    {lead.contact.phone}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
              <dt className="text-muted">Email</dt>
              <dd className="col-span-2 truncate">
                {lead.contact.email ? (
                  <a
                    className="text-brand-600 hover:underline"
                    href={`mailto:${lead.contact.email}`}
                  >
                    {lead.contact.email}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </dl>
            <div>
              <p className="label">Interests</p>
              <InterestChips interests={lead.interests} />
            </div>
          </section>

          <section className="card p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-semibold text-navy-900">Assigned Reps</h3>
              {isManager && !lead.archived && (
                <button
                  className="text-sm text-brand-600 hover:underline"
                  onClick={() => setModal('assignees')}
                >
                  Change
                </button>
              )}
            </div>
            <ul className="scroll-area max-h-48 space-y-1 text-sm">
              {lead.assignees.map((a) => (
                <li key={a.userId}>{a.name}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              Created by {lead.createdBy.name} · {formatDateTime(lead.createdAt)}
            </p>
          </section>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-2 lg:min-h-0">
          {lead.canWork && <LogActivityForm lead={lead} />}
          <Timeline leadId={lead.id} leadVersion={lead.version} />
        </div>
      </div>

      {modal === 'stage' && <StageModal lead={lead} onClose={() => setModal(null)} />}
      {modal === 'reopen' && <ReopenModal lead={lead} onClose={() => setModal(null)} />}
      {modal === 'assignees' && <AssigneesModal lead={lead} onClose={() => setModal(null)} />}
    </Page>
  );
}
