export enum ErrorCode {
  VALIDATION_FAILED = 'VALIDATION_FAILED',
  UNAUTHENTICATED = 'UNAUTHENTICATED',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  REFRESH_INVALID = 'REFRESH_INVALID',
  REFRESH_REUSED = 'REFRESH_REUSED',
  NOT_PERMITTED = 'NOT_PERMITTED',
  EMAIL_DOMAIN_NOT_ALLOWED = 'EMAIL_DOMAIN_NOT_ALLOWED',
  ACCOUNT_DEACTIVATED = 'ACCOUNT_DEACTIVATED',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  RULE_VIOLATION = 'RULE_VIOLATION',
  RATE_LIMITED = 'RATE_LIMITED',
  UPSTREAM_UNAVAILABLE = 'UPSTREAM_UNAVAILABLE',
  INTERNAL = 'INTERNAL',
}

export const ERROR_STATUS: Record<ErrorCode, number> = {
  [ErrorCode.VALIDATION_FAILED]: 400,
  [ErrorCode.UNAUTHENTICATED]: 401,
  [ErrorCode.INVALID_CREDENTIALS]: 401,
  [ErrorCode.REFRESH_INVALID]: 401,
  [ErrorCode.REFRESH_REUSED]: 401,
  [ErrorCode.NOT_PERMITTED]: 403,
  [ErrorCode.EMAIL_DOMAIN_NOT_ALLOWED]: 403,
  [ErrorCode.ACCOUNT_DEACTIVATED]: 403,
  [ErrorCode.NOT_FOUND]: 404,
  [ErrorCode.CONFLICT]: 409,
  [ErrorCode.RULE_VIOLATION]: 422,
  [ErrorCode.RATE_LIMITED]: 429,
  [ErrorCode.UPSTREAM_UNAVAILABLE]: 503,
  [ErrorCode.INTERNAL]: 500,
};

export interface ErrorDetail {
  field: string;
  rule: string;
  message?: string;
}

/** The one error shape every service returns. */
export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: ErrorDetail[];
    requestId?: string;
  };
}
