import { Link } from 'react-router-dom';
import { FollowUpBadge, InterestChips, StageBadge } from '../../components/ui';
import type { Lead } from '../../services/types';
import { ACTIVITY_LABEL } from '../../utils/labels';

/** One lead as a row: used by the follow-up dashboard and the leads list. */
export function LeadRow({ lead }: { lead: Lead }) {
  return (
    <Link
      to={`/leads/${lead.id}`}
      className={`block border-b border-line px-4 py-3 last:border-b-0 hover:bg-slate-50 ${
        lead.followUpStatus === 'OVERDUE' ? 'border-l-4 border-l-red-500' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-navy-900">{lead.businessName}</span>
        <span className="text-xs text-muted">{lead.area}</span>
        <StageBadge stage={lead.stage} />
        <FollowUpBadge status={lead.followUpStatus} date={lead.nextFollowUpDate} />
        {lead.archived && <span className="chip bg-zinc-200 text-zinc-600">Archived</span>}
        {!lead.canWork && !lead.archived && (
          <span className="chip bg-slate-100 text-slate-500">Read-only</span>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <InterestChips interests={lead.interests} />
        <span>{lead.assignees.map((a) => a.name).join(', ')}</span>
        {lead.lastActivity && (
          <span className="truncate">
            Last: {ACTIVITY_LABEL[lead.lastActivity.type]} – “{lead.lastActivity.summary}”
          </span>
        )}
      </div>
    </Link>
  );
}
