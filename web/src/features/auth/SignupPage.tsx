import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch } from '../../app/store';
import { ErrorBanner, Field } from '../../components/ui';
import { useSignupMutation } from '../../services/api';
import { toUiError } from '../../utils/errors';
import { sessionStarted } from './authSlice';
import { AuthCard } from './LoginPage';

/** Client-side checks mirror the server's; the server stays the source of truth. */
export function validateSignup(v: {
  name: string;
  email: string;
  password: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (v.name.trim().length < 2) errors.name = 'Enter your full name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) errors.email = 'Enter a valid email';
  if (v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) {
    errors.password = 'At least 8 characters, with a letter and a number';
  }
  return errors;
}

export function SignupPage() {
  const dispatch = useAppDispatch();
  const [signup, { isLoading, error }] = useSignupMutation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [touched, setTouched] = useState(false);
  const local = touched ? validateSignup(form) : {};
  const server = toUiError(error);
  const fieldError = (f: keyof typeof form) => local[f] ?? server?.fields[f];

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(validateSignup(form)).length) return;
    const result = await signup({ ...form, email: form.email.trim() });
    if ('data' in result && result.data) dispatch(sessionStarted(result.data));
  };

  return (
    <AuthCard title="Create your account" subtitle="Use your @kynhood.com work email">
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <ErrorBanner error={server && !Object.keys(server.fields).length ? server : null} />
        <Field label="Full name" error={fieldError('name')}>
          <input
            className="input"
            autoComplete="name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label="Work email" error={fieldError('email')}>
          <input
            className="input"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </Field>
        <Field
          label="Password"
          error={fieldError('password')}
          hint="At least 8 characters, with a letter and a number"
        >
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </Field>
        <button className="btn-primary w-full" disabled={isLoading}>
          {isLoading ? 'Creating account…' : 'Create account'}
        </button>
        <p className="text-xs text-muted">
          New accounts start with Employee access. If a Manager has already set your role, you get
          it as soon as you sign up.
        </p>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-brand-600 hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
