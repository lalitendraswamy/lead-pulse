import { Role, ServiceName } from '../common';

export const API_PREFIX = '/api/v1';

export type Access = 'public' | 'authenticated' | Role[];

export interface RouteRule {
  /** Matched against the path after `/api/v1`, without the query string. */
  pattern: RegExp;
  /** Metric label; never the raw URL, to keep label cardinality bounded. */
  label: string;
  target: ServiceName;
  access: Access;
  methods?: string[];
}

const REP_OR_MANAGER = [Role.SALES_REP, Role.MANAGER];
const ANY = 'authenticated' as const;

/**
 * Coarse authorisation and routing. Order matters: the first match wins.
 * Each service re-checks its own data-level rules (assignment, Manager-only actions).
 */
export const ROUTES: RouteRule[] = [
  {
    pattern: /^\/auth\/(signup|login)$/,
    label: '/auth/:action',
    target: ServiceName.IDENTITY,
    access: 'public',
    methods: ['POST'],
  },
  {
    pattern: /^\/auth\/(refresh|logout)$/,
    label: '/auth/:session',
    target: ServiceName.IDENTITY,
    access: 'public',
    methods: ['POST'],
  },
  {
    pattern: /^\/auth\/(logout-all|me)$/,
    label: '/auth/:self',
    target: ServiceName.IDENTITY,
    access: ANY,
  },
  {
    pattern: /^\/users\/assignable$/,
    label: '/users/assignable',
    target: ServiceName.IDENTITY,
    access: REP_OR_MANAGER,
  },
  {
    pattern: /^\/users(\/.*)?$/,
    label: '/users',
    target: ServiceName.IDENTITY,
    access: [Role.MANAGER],
  },
  {
    pattern: /^\/invites(\/.*)?$/,
    label: '/invites',
    target: ServiceName.IDENTITY,
    access: [Role.MANAGER],
  },
  {
    pattern: /^\/leads\/[^/]+\/activities$/,
    label: '/leads/:id/activities',
    target: ServiceName.ACTIVITY,
    access: REP_OR_MANAGER,
  },
  {
    pattern: /^\/leads(\/.*)?$/,
    label: '/leads',
    target: ServiceName.LEAD,
    access: REP_OR_MANAGER,
  },
  {
    pattern: /^\/dashboard(\/.*)?$/,
    label: '/dashboard',
    target: ServiceName.LEAD,
    access: REP_OR_MANAGER,
  },
  { pattern: /^\/overview$/, label: '/overview', target: ServiceName.LEAD, access: ANY },
];

export type RouteMatch =
  | { kind: 'match'; rule: RouteRule; path: string }
  | { kind: 'not_found' }
  | { kind: 'method_not_allowed' };

/** Resolves `/api/v1/...` to a rule. Internal routes are never reachable from outside. */
export function matchRoute(method: string, originalUrl: string): RouteMatch {
  const [pathname] = originalUrl.split('?');
  if (!pathname.startsWith(`${API_PREFIX}/`)) return { kind: 'not_found' };
  const path = pathname.slice(API_PREFIX.length).replace(/\/+$/, '') || '/';
  if (/(^|\/)internal(\/|$)/.test(path) || path.includes('..')) return { kind: 'not_found' };

  const rule = ROUTES.find((r) => r.pattern.test(path));
  if (!rule) return { kind: 'not_found' };
  if (rule.methods && !rule.methods.includes(method.toUpperCase()))
    return { kind: 'method_not_allowed' };
  return { kind: 'match', rule, path };
}

export function isAllowed(access: Access, role: Role | undefined): boolean {
  if (access === 'public') return true;
  if (!role) return false;
  if (access === 'authenticated') return true;
  return access.includes(role);
}
