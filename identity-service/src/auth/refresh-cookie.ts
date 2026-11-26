import type { Request, Response } from 'express';
import { AppException, CSRF_HEADER, REFRESH_COOKIE } from '../common';
import { ClientMeta } from './refresh-token.service';

/** httpOnly, SameSite=Strict, scoped to the auth path: JavaScript can never read it. */
export function setRefreshCookie(
  res: Response,
  raw: string,
  expiresAt: Date,
  secure: boolean,
): void {
  res.cookie(REFRESH_COOKIE.name, raw, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: REFRESH_COOKIE.path,
    maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
  });
}

export function clearRefreshCookie(res: Response, secure: boolean): void {
  res.clearCookie(REFRESH_COOKIE.name, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: REFRESH_COOKIE.path,
  });
}

export function readRefreshCookie(req: Request): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE.name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Cookie-authenticated routes require the custom header a cross-site form cannot send. */
export function assertCsrfHeader(req: Request): void {
  if (req.headers[CSRF_HEADER.name] !== CSRF_HEADER.value) {
    throw AppException.notPermitted(`Missing ${CSRF_HEADER.name} header`);
  }
}

export function clientMeta(req: Request): ClientMeta {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ?? req.ip ?? '';
  return { userAgent: String(req.headers['user-agent'] ?? ''), ip };
}
