import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppSelector } from '../../app/store';
import { ErrorBanner, Field, Page, PageHeader, Spinner } from '../../components/ui';
import {
  useAssignableUsersQuery,
  useCreateLeadMutation,
  useGetLeadQuery,
  useUpdateLeadMutation,
} from '../../services/api';
import type { Interest, LeadInput, LeadStage } from '../../services/types';
import { addDays, todayIst } from '../../utils/dates';
import { toUiError } from '../../utils/errors';
import { ACTIVE_STAGES, INTEREST_LABEL, INTERESTS, STAGE_LABEL } from '../../utils/labels';
import { selectRole } from '../auth/authSlice';

interface FormState {
  businessName: string;
  area: string;
  city: string;
  contactName: string;
  phone: string;
  email: string;
  interests: Interest[];
  stage: LeadStage;
  nextFollowUpDate: string;
  initialNote: string;
  assigneeIds: string[];
}

const empty = (): FormState => ({
  businessName: '',
  area: '',
  city: '',
  contactName: '',
  phone: '',
  email: '',
  interests: [],
  stage: 'NEW_LEAD',
  nextFollowUpDate: addDays(todayIst(), 1),
  initialNote: '',
  assigneeIds: [],
});

/** Mirrors the server rules so most mistakes are caught before a round trip. */
export function validateLead(f: FormState, isEdit: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.businessName.trim().length < 2)
    e.businessName = 'Business name must be at least 2 characters';
  if (f.area.trim().length < 2) e.area = 'Area must be at least 2 characters';
  if (f.contactName.trim().length < 2)
    e['contact.name'] = 'Contact name must be at least 2 characters';
  if (!f.phone.trim() && !f.email.trim()) e.contact = 'Add at least a phone number or an email';
  if (f.phone.trim() && !/^(\+?91|0)?[\s-]*[6-9](\d[\s-]*){9}$/.test(f.phone.trim())) {
    e['contact.phone'] = 'Enter a 10-digit Indian mobile number';
  }
  if (f.interests.length === 0) e.interests = 'Pick at least one interest';
  if (!isEdit && !f.nextFollowUpDate) e.nextFollowUpDate = 'Set the next follow-up date';
  if (f.nextFollowUpDate && f.nextFollowUpDate < todayIst())
    e.nextFollowUpDate = 'Follow-up date cannot be in the past';
  return e;
}

export function LeadFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const role = useAppSelector(selectRole);
  const { data: existing, isLoading: loadingLead } = useGetLeadQuery(id!, { skip: !isEdit });
  const { data: reps } = useAssignableUsersQuery(undefined, { skip: role !== 'MANAGER' || isEdit });
  const [createLead, createState] = useCreateLeadMutation();
  const [updateLead, updateState] = useUpdateLeadMutation();
  const [form, setForm] = useState<FormState>(empty);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (existing) {
      setForm({
        ...empty(),
        businessName: existing.businessName,
        area: existing.area,
        city: existing.city ?? '',
        contactName: existing.contact.name,
        phone: existing.contact.phone ?? '',
        email: existing.contact.email ?? '',
        interests: existing.interests,
        stage: existing.stage,
        nextFollowUpDate: existing.nextFollowUpDate ?? '',
      });
    }
  }, [existing]);

  const server = toUiError(isEdit ? updateState.error : createState.error);
  const local = submitted ? validateLead(form, isEdit) : {};
  const err = (k: string) => local[k] ?? server?.fields[k];
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const busy = createState.isLoading || updateState.isLoading;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(validateLead(form, isEdit)).length) return;
    const contact = {
      name: form.contactName.trim(),
      ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
    };
    if (isEdit && existing) {
      const result = await updateLead({
        id: existing.id,
        version: existing.version,
        businessName: form.businessName,
        area: form.area,
        city: form.city,
        contact,
        interests: form.interests,
        ...(existing.stage !== 'WON' &&
        existing.stage !== 'LOST' &&
        form.nextFollowUpDate !== existing.nextFollowUpDate
          ? { nextFollowUpDate: form.nextFollowUpDate }
          : {}),
      });
      if ('data' in result && result.data) navigate(`/leads/${result.data.id}`);
    } else {
      const body: LeadInput = {
        businessName: form.businessName,
        area: form.area,
        ...(form.city.trim() ? { city: form.city } : {}),
        contact,
        interests: form.interests,
        stage: form.stage,
        nextFollowUpDate: form.nextFollowUpDate,
        ...(form.initialNote.trim() ? { initialNote: form.initialNote } : {}),
        ...(form.assigneeIds.length ? { assigneeIds: form.assigneeIds } : {}),
      };
      const result = await createLead(body);
      if ('data' in result && result.data) navigate(`/leads/${result.data.id}`);
    }
  };

  if (isEdit && loadingLead) return <Spinner />;
  if (isEdit && existing && !existing.canWork) {
    return (
      <ErrorBanner
        error={{
          code: 'NOT_PERMITTED',
          message: 'Only assigned Sales Reps or a Manager can edit this lead.',
          fields: {},
        }}
      />
    );
  }

  return (
    <div className="max-w-3xl">
      <Page>
        <PageHeader title={isEdit ? `Edit ${existing?.businessName ?? 'lead'}` : 'New lead'} />
        <form className="card space-y-6 p-6" onSubmit={onSubmit} noValidate>
          <ErrorBanner error={server && !Object.keys(server.fields).length ? server : null} />
          {server?.code === 'CONFLICT' && (
            <p className="text-sm text-red-600">
              Someone else changed this lead. Reload the page to get the latest version.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" error={err('businessName')}>
              <input
                className="input"
                value={form.businessName}
                onChange={(e) => set({ businessName: e.target.value })}
              />
            </Field>
            <Field label="Area / neighbourhood" error={err('area')}>
              <input
                className="input"
                placeholder="e.g. Anna Nagar"
                value={form.area}
                onChange={(e) => set({ area: e.target.value })}
              />
            </Field>
            <Field label="City (optional)" error={err('city')}>
              <input
                className="input"
                value={form.city}
                onChange={(e) => set({ city: e.target.value })}
              />
            </Field>
          </div>

          <fieldset>
            <legend className="label">Contact</legend>
            {err('contact') && <p className="mb-2 text-xs text-red-600">{err('contact')}</p>}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Name" error={err('contact.name')}>
                <input
                  className="input"
                  value={form.contactName}
                  onChange={(e) => set({ contactName: e.target.value })}
                />
              </Field>
              <Field label="Phone" error={err('contact.phone')}>
                <input
                  className="input"
                  inputMode="tel"
                  placeholder="98765 43210"
                  value={form.phone}
                  onChange={(e) => set({ phone: e.target.value })}
                />
              </Field>
              <Field label="Email" error={err('contact.email')}>
                <input
                  className="input"
                  type="email"
                  value={form.email}
                  onChange={(e) => set({ email: e.target.value })}
                />
              </Field>
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">What might they want from KYN?</legend>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => {
                const on = form.interests.includes(i);
                return (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={on}
                    className={`chip border px-3 py-1.5 text-sm ${on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-muted'}`}
                    onClick={() =>
                      set({
                        interests: on
                          ? form.interests.filter((x) => x !== i)
                          : [...form.interests, i],
                      })
                    }
                  >
                    {INTEREST_LABEL[i]}
                  </button>
                );
              })}
            </div>
            {err('interests') && <p className="mt-1 text-xs text-red-600">{err('interests')}</p>}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            {!isEdit && (
              <Field label="Stage" error={err('stage')}>
                <select
                  className="input"
                  value={form.stage}
                  onChange={(e) => set({ stage: e.target.value as LeadStage })}
                >
                  {ACTIVE_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {STAGE_LABEL[s]}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {(!isEdit || (existing && existing.stage !== 'WON' && existing.stage !== 'LOST')) && (
              <Field label="Next follow-up" error={err('nextFollowUpDate')}>
                <input
                  className="input"
                  type="date"
                  min={todayIst()}
                  value={form.nextFollowUpDate}
                  onChange={(e) => set({ nextFollowUpDate: e.target.value })}
                />
              </Field>
            )}
          </div>

          {!isEdit && (
            <Field
              label="Short note (optional)"
              error={err('initialNote')}
              hint="Saved as the first entry on the lead's timeline"
            >
              <textarea
                className="input min-h-20"
                maxLength={1000}
                value={form.initialNote}
                onChange={(e) => set({ initialNote: e.target.value })}
              />
            </Field>
          )}

          {!isEdit && role === 'MANAGER' && (
            <Field
              label="Assign to (optional)"
              error={err('assigneeIds')}
              hint="Leave empty to assign the lead to yourself"
            >
              <select
                className="input min-h-24"
                multiple
                value={form.assigneeIds}
                onChange={(e) =>
                  set({ assigneeIds: Array.from(e.target.selectedOptions).map((o) => o.value) })
                }
              >
                {reps?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {/* Actions stay visible at the bottom of the screen while the form scrolls. */}
          <div className="sticky -bottom-6 -mx-6 -mb-6 flex justify-end gap-2 rounded-b-xl border-t border-line bg-white/95 px-6 py-3 backdrop-blur">
            <Link to={isEdit ? `/leads/${id}` : '/leads'} className="btn-secondary">
              Cancel
            </Link>
            <button className="btn-primary" disabled={busy}>
              {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Create lead'}
            </button>
          </div>
        </form>
      </Page>
    </div>
  );
}
