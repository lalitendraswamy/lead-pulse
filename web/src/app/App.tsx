import { ReactNode, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { Spinner } from '../components/ui';
import { selectRole, selectStatus } from '../features/auth/authSlice';
import { LoginPage } from '../features/auth/LoginPage';
import { SignupPage } from '../features/auth/SignupPage';
import { BoardPage } from '../features/board/BoardPage';
import { FollowUpsPage } from '../features/followups/FollowUpsPage';
import { LeadDetailPage } from '../features/leads/LeadDetailPage';
import { LeadFormPage } from '../features/leads/LeadFormPage';
import { LeadsPage } from '../features/leads/LeadsPage';
import { OverviewPage } from '../features/overview/OverviewPage';
import { TeamPage } from '../features/team/TeamPage';
import { refreshSession } from '../services/api';
import type { Role } from '../services/types';
import { useAppDispatch, useAppSelector } from './store';

/** Where a signed-in user lands: the company overview for every role (all roles can see it). */
export function homeFor(_role?: Role): string {
  return '/overview';
}

function RequireAuth({ children }: { children: ReactNode }) {
  const status = useAppSelector(selectStatus);
  const location = useLocation();
  if (status === 'restoring') return <Spinner label="Restoring your session…" />;
  if (status === 'anonymous')
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/** Hides screens a role may not use. The server enforces the same rules independently. */
function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const role = useAppSelector(selectRole);
  if (!role || !roles.includes(role)) return <Navigate to={homeFor(role)} replace />;
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const status = useAppSelector(selectStatus);
  const role = useAppSelector(selectRole);
  if (status === 'restoring') return <Spinner />;
  if (status === 'authenticated') return <Navigate to={homeFor(role)} replace />;
  return <>{children}</>;
}

/** Restores the session from the refresh cookie on load, and refreshes ~1 minute before expiry. */
function useSession() {
  const dispatch = useAppDispatch();
  const expiresAt = useAppSelector((s) => s.auth.expiresAt);

  useEffect(() => {
    void refreshSession(dispatch);
  }, [dispatch]);

  useEffect(() => {
    if (!expiresAt) return;
    const delay = Math.max(5_000, expiresAt - Date.now() - 60_000);
    const timer = window.setTimeout(() => void refreshSession(dispatch), delay);
    return () => window.clearTimeout(timer);
  }, [expiresAt, dispatch]);
}

const WORKERS: Role[] = ['SALES_REP', 'MANAGER'];

export function App() {
  useSession();
  const role = useAppSelector(selectRole);

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <LoginPage />
            </PublicOnly>
          }
        />
        <Route
          path="/signup"
          element={
            <PublicOnly>
              <SignupPage />
            </PublicOnly>
          }
        />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to={homeFor(role)} replace />} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route
            path="/follow-ups"
            element={
              <RequireRole roles={WORKERS}>
                <FollowUpsPage />
              </RequireRole>
            }
          />
          <Route
            path="/leads"
            element={
              <RequireRole roles={WORKERS}>
                <LeadsPage />
              </RequireRole>
            }
          />
          <Route
            path="/leads/new"
            element={
              <RequireRole roles={WORKERS}>
                <LeadFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/leads/:id"
            element={
              <RequireRole roles={WORKERS}>
                <LeadDetailPage />
              </RequireRole>
            }
          />
          <Route
            path="/leads/:id/edit"
            element={
              <RequireRole roles={WORKERS}>
                <LeadFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/board"
            element={
              <RequireRole roles={WORKERS}>
                <BoardPage />
              </RequireRole>
            }
          />
          <Route
            path="/team"
            element={
              <RequireRole roles={['MANAGER']}>
                <TeamPage />
              </RequireRole>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
