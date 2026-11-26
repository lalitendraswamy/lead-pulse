import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../app/store';
import { selectUser, sessionEnded } from '../features/auth/authSlice';
import { apiSlice, useFollowUpsQuery, useLogoutMutation } from '../services/api';
import type { Role } from '../services/types';
import { ROLE_LABEL } from '../utils/labels';

interface NavItem {
  to: string;
  label: string;
  roles: Role[];
}

/** Company overview comes first for everyone; Reps and Managers also see the working screens. */
export const NAV: NavItem[] = [
  { to: '/overview', label: 'Company overview', roles: ['EMPLOYEE', 'SALES_REP', 'MANAGER'] },
  { to: '/follow-ups', label: 'Follow-ups', roles: ['SALES_REP', 'MANAGER'] },
  { to: '/leads', label: 'Leads', roles: ['SALES_REP', 'MANAGER'] },
  { to: '/board', label: 'Board', roles: ['SALES_REP', 'MANAGER'] },
  { to: '/team', label: 'Team & access', roles: ['MANAGER'] },
];

export function navFor(role: Role): NavItem[] {
  return NAV.filter((n) => n.roles.includes(role));
}

function OverdueCount() {
  const { data } = useFollowUpsQuery({}, { pollingInterval: 5 * 60_000 });
  if (!data?.overdue.total) return null;
  return (
    <span className="ml-auto rounded-full bg-red-500 px-1.5 text-xs font-semibold text-white">
      {data.overdue.total}
    </span>
  );
}

export function Layout() {
  const user = useAppSelector(selectUser)!;
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [logout, { isLoading }] = useLogoutMutation();

  const onLogout = async () => {
    await logout()
      .unwrap()
      .catch(() => undefined);
    dispatch(sessionEnded());
    dispatch(apiSlice.util.resetApiState());
    navigate('/login');
  };

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="flex w-60 shrink-0 flex-col bg-navy-900 text-slate-200">
        <div className="flex items-center gap-2 px-5 py-5">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <div>
            <p className="font-semibold text-white">Lead Pulse</p>
            <p className="text-xs text-slate-400">Kynhood BD</p>
          </div>
        </div>
        <nav className="scroll-area flex min-h-0 flex-1 flex-col gap-1 px-3" aria-label="Main">
          {navFor(user.role).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center rounded-lg px-3 py-2 text-sm ${
                  isActive
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                }`
              }
            >
              {item.label}
              {item.to === '/follow-ups' && <OverdueCount />}
            </NavLink>
          ))}
        </nav>
        <div className="shrink-0 border-t border-navy-800 px-5 py-4">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="text-xs text-slate-400">{ROLE_LABEL[user.role]}</p>
          <button
            className="mt-3 text-xs text-teal-500 hover:underline"
            onClick={onLogout}
            disabled={isLoading}
          >
            Log out
          </button>
        </div>
      </aside>
      {/* The only page-level scroller. "Fill" pages fit it exactly and scroll inside their panels. */}
      <main className="scroll-area min-w-0 flex-1 bg-surface px-8 py-6">
        <Outlet />
      </main>
    </div>
  );
}
