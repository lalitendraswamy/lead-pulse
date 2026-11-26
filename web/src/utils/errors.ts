import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import type { SerializedError } from '@reduxjs/toolkit';
import type { ApiErrorBody } from '../services/types';

export interface UiError {
  code: string;
  message: string;
  fields: Record<string, string>;
  requestId?: string;
}

function isApiBody(data: unknown): data is ApiErrorBody {
  return (
    typeof data === 'object' &&
    data !== null &&
    'error' in data &&
    typeof (data as ApiErrorBody).error?.code === 'string'
  );
}

/** Turns any RTK Query error into a message, per-field messages and the request ID to quote. */
export function toUiError(
  error: FetchBaseQueryError | SerializedError | undefined | null,
): UiError | null {
  if (!error) return null;
  if ('status' in error) {
    if (isApiBody(error.data)) {
      const fields: Record<string, string> = {};
      for (const d of error.data.error.details ?? []) {
        if (!fields[d.field]) fields[d.field] = d.message ?? `${d.field} is invalid`;
      }
      return {
        code: error.data.error.code,
        message: error.data.error.message,
        fields,
        requestId: error.data.error.requestId,
      };
    }
    if (error.status === 'FETCH_ERROR') {
      return {
        code: 'NETWORK',
        message: 'Cannot reach the server. Is the gateway running?',
        fields: {},
      };
    }
    return {
      code: String(error.status),
      message: 'Something went wrong. Please try again.',
      fields: {},
    };
  }
  return { code: 'CLIENT', message: error.message ?? 'Something went wrong.', fields: {} };
}
