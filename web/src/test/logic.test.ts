import { describe, expect, it } from 'vitest';
import reducer, { sessionEnded, sessionStarted } from '../features/auth/authSlice';
import { navFor } from '../components/Layout';
import { homeFor } from '../app/App';
import { validateSignup } from '../features/auth/SignupPage';
import { validateLead } from '../features/leads/LeadFormPage';
import { describeSystem } from '../features/activities/Timeline';
import { countActiveFilters } from '../features/leads/LeadFiltersBar';
import { toUiError } from '../utils/errors';
import { addDays, relativeFollowUp, todayIst } from '../utils/dates';
import type { Activity, AuthResponse } from '../services/types';

describe('auth slice', () => {
  const auth: AuthResponse = {
    accessToken: 'token',
    tokenType: 'Bearer',
    expiresIn: 900,
    user: {
      id: 'u1',
      name: 'Priya S',
      email: 'priya@kynhood.com',
      role: 'SALES_REP',
      status: 'ACTIVE',
      lastLoginAt: null,
      createdAt: '',
    },
  };

  it('keeps the access token in memory and clears it on logout', () => {
    const started = reducer(undefined, sessionStarted(auth));
    expect(started).toMatchObject({ accessToken: 'token', status: 'authenticated' });
    expect(started.expiresAt).toBeGreaterThan(Date.now());
    expect(reducer(started, sessionEnded())).toMatchObject({
      accessToken: null,
      user: null,
      status: 'anonymous',
    });
  });
});

describe('role-based navigation', () => {
  it('shows Employees only the company overview', () => {
    expect(navFor('EMPLOYEE').map((n) => n.to)).toEqual(['/overview']);
    expect(homeFor('EMPLOYEE')).toBe('/overview');
  });

  it('shows Team & access to Managers only', () => {
    expect(navFor('SALES_REP').map((n) => n.to)).not.toContain('/team');
    expect(navFor('MANAGER').map((n) => n.to)).toContain('/team');
  });

  it('puts Company overview first and lands every role on it after login', () => {
    for (const role of ['EMPLOYEE', 'SALES_REP', 'MANAGER'] as const) {
      expect(navFor(role)[0]?.to).toBe('/overview');
      expect(homeFor(role)).toBe('/overview');
    }
  });
});

describe('form validation mirrors the server', () => {
  it('validates sign-up', () => {
    expect(validateSignup({ name: 'P', email: 'bad', password: 'short' })).toEqual({
      name: expect.any(String),
      email: expect.any(String),
      password: expect.any(String),
    });
    expect(
      validateSignup({ name: 'Priya S', email: 'priya@kynhood.com', password: 'Passw0rd' }),
    ).toEqual({});
  });

  it('validates a new lead', () => {
    const base = {
      businessName: 'Anna Nagar Bakery',
      area: 'Anna Nagar',
      city: '',
      contactName: 'Ravi K',
      phone: '98765 43210',
      email: '',
      interests: ['DEALS_OFFERS' as const],
      stage: 'NEW_LEAD' as const,
      nextFollowUpDate: addDays(todayIst(), 1),
      initialNote: '',
      assigneeIds: [],
    };
    expect(validateLead(base, false)).toEqual({});
    expect(validateLead({ ...base, phone: '', email: '' }, false).contact).toBeDefined();
    expect(validateLead({ ...base, phone: '12345' }, false)['contact.phone']).toBeDefined();
    expect(validateLead({ ...base, interests: [] }, false).interests).toBeDefined();
    expect(
      validateLead({ ...base, nextFollowUpDate: '2020-01-01' }, false).nextFollowUpDate,
    ).toBeDefined();
  });
});

describe('errors', () => {
  it('maps the API error body to a message, field errors and the request id', () => {
    const ui = toUiError({
      status: 400,
      data: {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Validation failed',
          details: [
            { field: 'email', rule: 'isEmail', message: 'email must be a valid email address' },
          ],
          requestId: 'r-1',
        },
      },
    });
    expect(ui).toEqual({
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      fields: { email: 'email must be a valid email address' },
      requestId: 'r-1',
    });
    expect(toUiError({ status: 'FETCH_ERROR', error: 'down' })?.code).toBe('NETWORK');
  });
});

describe('timeline and dates', () => {
  it('describes system entries', () => {
    const a = {
      type: 'STAGE_CHANGED',
      kind: 'SYSTEM',
      meta: { fromStage: 'CONTACTED', toStage: 'INTERESTED', nextFollowUpDate: '2026-11-29' },
    } as Activity;
    expect(describeSystem(a)).toContain('from Contacted to Interested');
  });

  it('describes follow-up dates relative to today', () => {
    expect(relativeFollowUp('2026-11-24', '2026-11-26')).toBe('2 days overdue');
    expect(relativeFollowUp('2026-11-26', '2026-11-26')).toBe('Due today');
    expect(relativeFollowUp('2026-11-27', '2026-11-26')).toBe('Tomorrow');
  });
});

describe('countActiveFilters', () => {
  it('counts nothing for empty or blank filters', () => {
    expect(countActiveFilters({})).toBe(0);
    expect(countActiveFilters({ q: '   ', area: '', stage: [], interest: [] })).toBe(0);
  });

  it('counts each filter that is set', () => {
    expect(
      countActiveFilters({
        q: 'Anna',
        stage: ['CONTACTED'],
        interest: ['DEALS_OFFERS'],
        area: 'Adyar',
        assigneeId: 'me',
        includeArchived: true,
      }),
    ).toBe(6);
  });

  it('ignores stage on the board, which has no stage filter', () => {
    expect(countActiveFilters({ stage: ['CONTACTED'], q: 'x' }, false)).toBe(1);
  });
});
