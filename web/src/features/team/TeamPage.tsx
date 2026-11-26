import { FormEvent, useState } from 'react';
import { useAppSelector } from '../../app/store';
import {
  ErrorBanner,
  Field,
  Modal,
  Page,
  PageHeader,
  Pagination,
  Spinner,
} from '../../components/ui';
import {
  useCancelInviteMutation,
  useChangeRoleMutation,
  useChangeStatusMutation,
  useCreateInviteMutation,
  useListInvitesQuery,
  useListUsersQuery,
  useUpdateInviteMutation,
} from '../../services/api';
import type { Role } from '../../services/types';
import { formatDateTime } from '../../utils/dates';
import { useDebounced } from '../../utils/useDebounced';
import { toUiError } from '../../utils/errors';
import { ROLE_LABEL } from '../../utils/labels';
import { selectUser } from '../auth/authSlice';

const ROLES: Role[] = ['EMPLOYEE', 'SALES_REP', 'MANAGER'];

function InviteModal({ onClose }: { onClose: () => void }) {
  const [createInvite, { isLoading, error }] = useCreateInviteMutation();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('SALES_REP');
  const ui = toUiError(error);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await createInvite({ email: email.trim(), role });
    if ('data' in result) onClose();
  };

  return (
    <Modal title="Pre-assign a role" onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <ErrorBanner error={ui && !Object.keys(ui.fields).length ? ui : null} />
        <Field label="Work email" error={ui?.fields.email} hint="Must be an @kynhood.com address">
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field label="Role" error={ui?.fields.role}>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="SALES_REP">Sales Rep</option>
            <option value="MANAGER">Manager</option>
          </select>
        </Field>
        <p className="text-xs text-muted">
          When this person signs up with this email and sets a password, their account starts with
          this role.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={isLoading || !email}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TeamPage() {
  const me = useAppSelector(selectUser)!;
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q);
  const users = useListUsersQuery({ q: debouncedQ.trim() || undefined, page });
  const invites = useListInvitesQuery({ status: 'PENDING' });
  const [changeRole, roleState] = useChangeRoleMutation();
  const [changeStatus, statusState] = useChangeStatusMutation();
  const [updateInvite] = useUpdateInviteMutation();
  const [cancelInvite] = useCancelInviteMutation();
  const [inviting, setInviting] = useState(false);
  const actionError = toUiError(roleState.error ?? statusState.error);

  return (
    <Page fill>
      <PageHeader
        title="Team & access"
        subtitle="Role changes and deactivations end that person's sessions; they take effect within 15 minutes."
        actions={
          <button className="btn-primary" onClick={() => setInviting(true)}>
            + Pre-assign role
          </button>
        }
      />
      <ErrorBanner error={actionError} />

      {/* Pending invites stay short (capped height) so the user table keeps most of the screen. */}
      <section className="card flex max-h-56 shrink-0 flex-col overflow-hidden">
        <header className="shrink-0 border-b border-line px-4 py-3 font-semibold text-navy-900">
          Invited, not registered ({invites.data?.meta.total ?? 0})
        </header>
        <div className="scroll-area min-h-0 flex-1">
          {invites.isLoading && <Spinner />}
          {invites.data?.data.length === 0 && (
            <p className="px-4 py-4 text-sm text-muted">No pending invites.</p>
          )}
          {invites.data?.data.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 text-sm"
            >
              <span className="min-w-56 flex-1 font-medium">{inv.email}</span>
              <select
                className="input !w-36"
                aria-label={`Role for ${inv.email}`}
                value={inv.role}
                onChange={(e) => updateInvite({ id: inv.id, role: e.target.value as Role })}
              >
                <option value="SALES_REP">Sales Rep</option>
                <option value="MANAGER">Manager</option>
              </select>
              <span className="text-xs text-muted">
                by {inv.invitedBy.name} · {formatDateTime(inv.createdAt)}
              </span>
              <button className="btn-danger !py-1" onClick={() => cancelInvite(inv.id)}>
                Cancel
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="card panel lg:flex-1">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="font-semibold text-navy-900">
            Registered users ({users.data?.meta.total ?? 0})
          </h2>
          <input
            className="input !w-64"
            type="search"
            placeholder="Search name or email"
            aria-label="Search users"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </header>
        <ErrorBanner error={toUiError(users.error)} onRetry={users.refetch} />
        {users.isLoading && <Spinner />}
        <div className={`scroll-area min-h-0 flex-1 ${users.isFetching ? 'opacity-60' : ''}`}>
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase text-muted shadow-[inset_0_-1px_0_var(--color-line)]">
              <tr>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Last login</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {users.data?.data.map((u) => {
                const self = u.id === me.id;
                const active = u.status === 'ACTIVE';
                return (
                  <tr key={u.id} className={`border-t border-line ${active ? '' : 'text-muted'}`}>
                    <td className="px-4 py-2">
                      <p className="font-medium">
                        {u.name}
                        {self && ' (you)'}
                      </p>
                      <p className="text-xs text-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-2">
                      {self ? (
                        ROLE_LABEL[u.role]
                      ) : (
                        <select
                          className="input !w-36"
                          aria-label={`Role for ${u.name}`}
                          value={u.role}
                          onChange={(e) => changeRole({ id: u.id, role: e.target.value as Role })}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-2">{active ? 'Active' : 'Deactivated'}</td>
                    <td className="px-4 py-2 text-xs">
                      {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {!self && (
                        <button
                          className={active ? 'btn-danger !py-1' : 'btn-secondary !py-1'}
                          onClick={() =>
                            changeStatus({ id: u.id, status: active ? 'DEACTIVATED' : 'ACTIVE' })
                          }
                        >
                          {active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {users.data?.data.length === 0 && (
            <p className="px-4 py-6 text-sm text-muted">No users match “{q}”.</p>
          )}
        </div>
        {users.data && (
          <Pagination
            page={users.data.meta.page}
            totalPages={users.data.meta.totalPages}
            total={users.data.meta.total}
            limit={users.data.meta.limit}
            onPage={setPage}
          />
        )}
      </section>
      {inviting && <InviteModal onClose={() => setInviting(false)} />}
    </Page>
  );
}
