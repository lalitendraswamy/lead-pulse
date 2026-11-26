/** Validation limits from the API & DB design doc, kept in one place so API, DB and UI agree. */
export const LIMITS = {
  userName: { min: 2, max: 80 },
  password: { min: 8, max: 72 },
  businessName: { min: 2, max: 120 },
  area: { min: 2, max: 80 },
  city: { max: 60 },
  contactName: { min: 2, max: 80 },
  interests: { min: 1, max: 5 },
  assignees: { min: 1, max: 10 },
  lostReason: { min: 1, max: 300 },
  activitySummary: { min: 1, max: 1000 },
  initialNote: { max: 1000 },
  lastActivitySummary: 140,
  activityBackdateDays: 30,
  page: { defaultLimit: 20, maxLimit: 100 },
  dashboardSection: { defaultLimit: 50, maxLimit: 100 },
  boardColumn: { defaultLimit: 50, maxLimit: 100 },
} as const;

export const TOKEN_TTL = {
  accessSeconds: 15 * 60,
  refreshSeconds: 7 * 24 * 60 * 60,
  familyMaxSeconds: 30 * 24 * 60 * 60,
  internalSeconds: 60,
} as const;

export const REFRESH_COOKIE = {
  name: 'lp_refresh',
  path: '/api/v1/auth',
} as const;

/** Custom header required on cookie-authenticated requests (CSRF defence). */
export const CSRF_HEADER = { name: 'x-requested-with', value: 'lead-pulse' } as const;

export const REQUEST_ID_HEADER = 'x-request-id';
