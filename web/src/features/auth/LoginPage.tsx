import { FormEvent, ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch } from '../../app/store';
import { ErrorBanner, Field } from '../../components/ui';
import { useLoginMutation } from '../../services/api';
import { toUiError } from '../../utils/errors';
import { sessionStarted } from './authSlice';

export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2 text-white">
          <img src="/favicon.svg" alt="" className="h-9 w-9" />
          <span className="text-xl font-semibold">Lead Pulse</span>
        </div>
        <div className="card p-6">
          <h1 className="text-lg font-semibold text-navy-900">{title}</h1>
          <p className="mb-5 mt-1 text-sm text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const dispatch = useAppDispatch();
  const [login, { isLoading, error }] = useLoginMutation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const uiError = toUiError(error);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await login({ email, password });
    if ('data' in result && result.data) dispatch(sessionStarted(result.data));
  };

  return (
    <AuthCard title="Log in" subtitle="Kynhood business development team">
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <ErrorBanner error={uiError && !Object.keys(uiError.fields).length ? uiError : null} />
        <Field label="Work email" error={uiError?.fields.email}>
          <input
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field label="Password" error={uiError?.fields.password}>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <button className="btn-primary w-full" disabled={isLoading || !email || !password}>
          {isLoading ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        New to Lead Pulse?{' '}
        <Link to="/signup" className="text-brand-600 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}
