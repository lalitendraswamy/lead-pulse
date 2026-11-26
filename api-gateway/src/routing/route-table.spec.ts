import { Role, ServiceName } from '../common';
import { isAllowed, matchRoute } from './route-table';

describe('gateway route table', () => {
  const target = (method: string, url: string) => {
    const m = matchRoute(method, url);
    return m.kind === 'match' ? m.rule.target : m.kind;
  };

  it('routes each prefix to its owning service', () => {
    expect(target('POST', '/api/v1/auth/login')).toBe(ServiceName.IDENTITY);
    expect(target('GET', '/api/v1/users?page=2')).toBe(ServiceName.IDENTITY);
    expect(target('POST', '/api/v1/invites')).toBe(ServiceName.IDENTITY);
    expect(target('GET', '/api/v1/leads/6746a1b2c3d4e5f607182930')).toBe(ServiceName.LEAD);
    expect(target('GET', '/api/v1/leads/board')).toBe(ServiceName.LEAD);
    expect(target('GET', '/api/v1/dashboard/follow-ups')).toBe(ServiceName.LEAD);
    expect(target('GET', '/api/v1/overview')).toBe(ServiceName.LEAD);
    expect(target('POST', '/api/v1/leads/6746a1b2c3d4e5f607182930/activities')).toBe(
      ServiceName.ACTIVITY,
    );
  });

  it('never exposes internal routes or unknown paths', () => {
    expect(target('GET', '/api/v1/internal/users')).toBe('not_found');
    expect(target('GET', '/api/v1/leads/internal/x')).toBe('not_found');
    expect(target('GET', '/internal/users')).toBe('not_found');
    expect(target('GET', '/api/v1/../internal')).toBe('not_found');
    expect(target('GET', '/api/v1/nope')).toBe('not_found');
  });

  it('only allows POST on the public auth routes', () => {
    expect(target('GET', '/api/v1/auth/login')).toBe('method_not_allowed');
  });

  it('applies coarse role checks', () => {
    const access = (url: string) => {
      const m = matchRoute('GET', url);
      if (m.kind !== 'match') throw new Error('no match');
      return m.rule.access;
    };
    expect(isAllowed(access('/api/v1/overview'), Role.EMPLOYEE)).toBe(true);
    expect(isAllowed(access('/api/v1/leads'), Role.EMPLOYEE)).toBe(false);
    expect(isAllowed(access('/api/v1/leads'), Role.SALES_REP)).toBe(true);
    expect(isAllowed(access('/api/v1/users'), Role.SALES_REP)).toBe(false);
    expect(isAllowed(access('/api/v1/users/assignable'), Role.SALES_REP)).toBe(true);
    expect(isAllowed(access('/api/v1/invites'), Role.MANAGER)).toBe(true);
    expect(isAllowed(access('/api/v1/auth/me'), undefined)).toBe(false);
  });
});
