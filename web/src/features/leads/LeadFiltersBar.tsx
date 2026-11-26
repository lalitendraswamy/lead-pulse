import { useRef } from 'react';
import { useAppSelector } from '../../app/store';
import { useAssignableUsersQuery } from '../../services/api';
import type { Interest, LeadFilters, LeadStage } from '../../services/types';
import { INTEREST_LABEL, INTERESTS, STAGE_LABEL, STAGES } from '../../utils/labels';
import { selectRole } from '../auth/authSlice';

/** Text input with a ✕ button that clears it and puts the cursor back in the field. */
function ClearableInput({
  value,
  onChange,
  placeholder,
  label,
  className = '',
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={`relative ${className}`}>
      <input
        ref={ref}
        className="input pr-8"
        placeholder={placeholder}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            onChange('');
          }
        }}
      />
      {value && (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          title="Clear"
          className="absolute inset-y-0 right-1.5 my-auto flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-slate-100 hover:text-ink"
          onClick={() => {
            onChange('');
            ref.current?.focus();
          }}
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
            <path
              d="M4 4l8 8M12 4l-8 8"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}

/** How many filters are set, for the "Clear all" button. */
export function countActiveFilters(f: LeadFilters, showStage = true): number {
  return [
    !!f.q?.trim(),
    showStage && !!f.stage?.length,
    !!f.interest?.length,
    !!f.area?.trim(),
    !!f.assigneeId,
    !!f.includeArchived,
  ].filter(Boolean).length;
}

/** Filters shared by the leads list and the board. */
export function LeadFiltersBar({
  value,
  onChange,
  showStage = true,
}: {
  value: LeadFilters;
  onChange: (next: LeadFilters) => void;
  showStage?: boolean;
}) {
  const role = useAppSelector(selectRole);
  const { data: reps } = useAssignableUsersQuery();
  const set = (patch: Partial<LeadFilters>) => onChange({ ...value, ...patch });
  const active = countActiveFilters(value, showStage);

  return (
    <div className="card flex shrink-0 flex-wrap items-end gap-3 p-3">
      <div className="min-w-48 flex-1">
        <span className="label">Search business</span>
        <ClearableInput
          label="Search business"
          placeholder="Name contains…"
          value={value.q ?? ''}
          onChange={(q) => set({ q })}
        />
      </div>
      {showStage && (
        <label>
          <span className="label">Stage</span>
          <select
            className="input"
            value={value.stage?.[0] ?? ''}
            onChange={(e) =>
              set({ stage: e.target.value ? [e.target.value as LeadStage] : undefined })
            }
          >
            <option value="">All stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        <span className="label">Interest</span>
        <select
          className="input"
          value={value.interest?.[0] ?? ''}
          onChange={(e) =>
            set({ interest: e.target.value ? [e.target.value as Interest] : undefined })
          }
        >
          <option value="">All interests</option>
          {INTERESTS.map((i) => (
            <option key={i} value={i}>
              {INTEREST_LABEL[i]}
            </option>
          ))}
        </select>
      </label>
      <div>
        <span className="label">Area</span>
        <ClearableInput
          label="Area"
          className="w-44"
          placeholder="e.g. Anna Nagar"
          value={value.area ?? ''}
          onChange={(area) => set({ area })}
        />
      </div>
      <label>
        <span className="label">Assigned to</span>
        <select
          className="input"
          value={value.assigneeId ?? ''}
          onChange={(e) => set({ assigneeId: e.target.value || undefined })}
        >
          <option value="">Everyone</option>
          <option value="me">Me</option>
          {reps?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      {role === 'MANAGER' && (
        <label className="flex items-center gap-2 pb-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={!!value.includeArchived}
            onChange={(e) => set({ includeArchived: e.target.checked })}
          />
          Include archived
        </label>
      )}
      <button
        type="button"
        className="btn-secondary ml-auto"
        disabled={active === 0}
        onClick={() => onChange({})}
        title={active ? 'Remove every filter' : 'No filters applied'}
      >
        Clear all filters
        {active > 0 && (
          <span className="rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">
            {active}
          </span>
        )}
      </button>
    </div>
  );
}
