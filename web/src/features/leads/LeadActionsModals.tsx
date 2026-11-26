import { FormEvent, useState } from 'react';
import { ErrorBanner, Field, Modal } from '../../components/ui';
import {
  useAssignableUsersQuery,
  useChangeStageMutation,
  useReopenLeadMutation,
  useSetAssigneesMutation,
} from '../../services/api';
import type { Lead, LeadStage } from '../../services/types';
import { addDays, todayIst } from '../../utils/dates';
import { toUiError } from '../../utils/errors';
import { ACTIVE_STAGES, isClosed, STAGE_LABEL, STAGES } from '../../utils/labels';

/** Stage change with the inputs each target needs: a date for active stages, a reason for LOST. */
export function StageModal({
  lead,
  initialStage,
  onClose,
}: {
  lead: Lead;
  initialStage?: LeadStage;
  onClose: () => void;
}) {
  const [changeStage, { isLoading, error }] = useChangeStageMutation();
  const [stage, setStage] = useState<LeadStage>(initialStage ?? lead.stage);
  const [date, setDate] = useState(
    lead.nextFollowUpDate && lead.nextFollowUpDate >= todayIst()
      ? lead.nextFollowUpDate
      : addDays(todayIst(), 1),
  );
  const [reason, setReason] = useState('');
  const ui = toUiError(error);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await changeStage({
      id: lead.id,
      version: lead.version,
      stage,
      ...(isClosed(stage) ? {} : { nextFollowUpDate: date }),
      ...(stage === 'LOST' ? { lostReason: reason } : {}),
    });
    if ('data' in result) onClose();
  };

  return (
    <Modal title={`Change stage – ${lead.businessName}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <ErrorBanner error={ui && !Object.keys(ui.fields).length ? ui : null} />
        <Field label="New stage">
          <select
            className="input"
            value={stage}
            onChange={(e) => setStage(e.target.value as LeadStage)}
          >
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        {!isClosed(stage) && (
          <Field label="Next follow-up" error={ui?.fields.nextFollowUpDate}>
            <input
              className="input"
              type="date"
              min={todayIst()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </Field>
        )}
        {stage === 'LOST' && (
          <Field label="Why was it lost?" error={ui?.fields.lostReason}>
            <textarea
              className="input"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </Field>
        )}
        {isClosed(stage) && (
          <p className="text-xs text-muted">
            Closing a lead removes it from follow-ups. Only a Manager can reopen it.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={isLoading || (stage === 'LOST' && !reason.trim())}
          >
            {isLoading ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ReopenModal({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const [reopen, { isLoading, error }] = useReopenLeadMutation();
  const [stage, setStage] = useState<LeadStage>('CONTACTED');
  const [date, setDate] = useState(addDays(todayIst(), 1));
  const ui = toUiError(error);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await reopen({
      id: lead.id,
      version: lead.version,
      stage,
      nextFollowUpDate: date,
    });
    if ('data' in result) onClose();
  };

  return (
    <Modal title={`Reopen ${lead.businessName}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <ErrorBanner error={ui && !Object.keys(ui.fields).length ? ui : null} />
        <Field label="Move back to">
          <select
            className="input"
            value={stage}
            onChange={(e) => setStage(e.target.value as LeadStage)}
          >
            {ACTIVE_STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Next follow-up" error={ui?.fields.nextFollowUpDate}>
          <input
            className="input"
            type="date"
            min={todayIst()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={isLoading}>
            Reopen
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function AssigneesModal({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const { data: reps } = useAssignableUsersQuery();
  const [setAssignees, { isLoading, error }] = useSetAssigneesMutation();
  const [selected, setSelected] = useState<string[]>(lead.assignees.map((a) => a.userId));
  const ui = toUiError(error);
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // Keep current assignees visible even if they were deactivated since.
  const options = [
    ...(reps ?? []),
    ...lead.assignees
      .filter((a) => !reps?.some((r) => r.id === a.userId))
      .map((a) => ({ id: a.userId, name: `${a.name} (inactive)`, role: 'SALES_REP' as const })),
  ];

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await setAssignees({
      id: lead.id,
      version: lead.version,
      assigneeIds: selected,
    });
    if ('data' in result) onClose();
  };

  return (
    <Modal title="Assigned Reps" onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <ErrorBanner error={ui} />
        <div className="scroll-area max-h-64 space-y-1 rounded-lg border border-line p-1">
          {options.map((r) => (
            <label
              key={r.id}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={selected.includes(r.id)}
                onChange={() => toggle(r.id)}
              />
              <span className="text-sm">{r.name}</span>
              <span className="text-xs text-muted">
                {r.role === 'MANAGER' ? 'Manager' : 'Sales Rep'}
              </span>
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">
          A lead needs at least one and at most ten assigned Reps.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={isLoading || selected.length === 0}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
