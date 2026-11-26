import { ERROR_STATUS, ErrorCode, ErrorDetail } from './error-codes';

/**
 * The only exception type business code throws. The global filter turns it into the
 * standard error body, so services never build HTTP responses for errors by hand.
 */
export class AppException extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppException';
    this.status = ERROR_STATUS[code];
  }

  static validation(message: string, details?: ErrorDetail[]): AppException {
    return new AppException(ErrorCode.VALIDATION_FAILED, message, details);
  }

  static field(field: string, rule: string, message: string): AppException {
    return new AppException(ErrorCode.VALIDATION_FAILED, message, [{ field, rule, message }]);
  }

  static notFound(what = 'Resource'): AppException {
    return new AppException(ErrorCode.NOT_FOUND, `${what} not found`);
  }

  static notPermitted(message = 'You are not allowed to do this'): AppException {
    return new AppException(ErrorCode.NOT_PERMITTED, message);
  }

  static conflict(message: string): AppException {
    return new AppException(ErrorCode.CONFLICT, message);
  }

  static rule(message: string): AppException {
    return new AppException(ErrorCode.RULE_VIOLATION, message);
  }

  static unauthenticated(message = 'Authentication required'): AppException {
    return new AppException(ErrorCode.UNAUTHENTICATED, message);
  }

  static upstream(service: string): AppException {
    return new AppException(
      ErrorCode.UPSTREAM_UNAVAILABLE,
      `${service} is temporarily unavailable, please retry`,
    );
  }

  static staleVersion(): AppException {
    return new AppException(
      ErrorCode.CONFLICT,
      'This lead was changed by someone else. Reload it and try again.',
    );
  }
}
