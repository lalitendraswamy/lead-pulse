import { Inject, Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createProxyMiddleware } from 'http-proxy-middleware';
import * as jwt from 'jsonwebtoken';
import {
  Actor,
  AllExceptionsFilter,
  AppException,
  CONFIG,
  ErrorCode,
  ERROR_STATUS,
  InternalTokenService,
  REQUEST_ID_HEADER,
  Role,
  ServiceName,
} from '../common';
import { GatewayConfig } from '../config/config';
import { API_PREFIX, isAllowed, matchRoute, RouteRule } from './route-table';

export const ACCESS_TOKEN_ISSUER = 'lead-pulse-identity';
export const ACCESS_TOKEN_AUDIENCE = 'lead-pulse-api';

interface AccessClaims {
  sub: string;
  role: Role;
  name: string;
}

type GatewayRequest = Omit<Request, 'id'> & Request & { actor?: Actor; rule?: RouteRule };

const errorFilter = new AllExceptionsFilter();

/** Writes the standard error body; used because these run before Nest's exception filters. */
export function sendError(req: GatewayRequest, res: Response, err: unknown): void {
  const body = errorFilter.toBody(err);
  body.error.requestId = req.id === undefined ? undefined : String(req.id);
  res.status(ERROR_STATUS[body.error.code]).json(body);
}

function limiter(
  windowMs: number,
  limit: number,
  key: (req: GatewayRequest) => string,
): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => key(req as GatewayRequest),
    handler: (req, res) =>
      sendError(
        req as GatewayRequest,
        res,
        new AppException(
          ErrorCode.RATE_LIMITED,
          'Too many requests. Please wait a moment and try again.',
        ),
      ),
  });
}

/**
 * The gateway pipeline for every `/api/v1` request:
 * route match → access-token check → role check → rate limits → internal token → proxy.
 */
@Injectable()
export class GatewayMiddleware implements NestMiddleware {
  private readonly logger = new Logger('Gateway');
  private readonly proxies: Record<string, RequestHandler>;
  private readonly targets: Record<string, string>;
  private readonly loginLimit: RequestHandler;
  private readonly signupLimit: RequestHandler;
  private readonly globalLimit: RequestHandler;

  constructor(
    @Inject(CONFIG) private readonly config: GatewayConfig,
    private readonly tokens: InternalTokenService,
  ) {
    const ip = (req: GatewayRequest) => req.ip ?? 'unknown';
    this.loginLimit = limiter(60_000, config.LOGIN_LIMIT_PER_MINUTE, ip);
    this.signupLimit = limiter(3_600_000, config.SIGNUP_LIMIT_PER_HOUR, ip);
    this.globalLimit = limiter(
      60_000,
      config.RATE_LIMIT_PER_MINUTE,
      (req) => req.actor?.userId ?? ip(req),
    );

    this.targets = {
      [ServiceName.IDENTITY]: config.IDENTITY_SERVICE_URL,
      [ServiceName.LEAD]: config.LEAD_SERVICE_URL,
      [ServiceName.ACTIVITY]: config.ACTIVITY_SERVICE_URL,
    };
    this.proxies = Object.fromEntries(
      Object.entries(this.targets).map(([name, target]) => [
        name,
        this.proxy(name as ServiceName, target),
      ]),
    );
  }

  use(req: GatewayRequest, res: Response, next: NextFunction): void {
    const match = matchRoute(req.method, req.originalUrl);
    if (match.kind === 'not_found') return sendError(req, res, AppException.notFound('Route'));
    if (match.kind === 'method_not_allowed') {
      return sendError(req, res, AppException.notFound('Route'));
    }
    const { rule } = match;
    req.rule = rule;
    res.locals.routeLabel = `${API_PREFIX}${rule.label}`;

    try {
      if (rule.access !== 'public') {
        req.actor = this.authenticate(req);
        if (!isAllowed(rule.access, req.actor.role)) throw AppException.notPermitted();
      }
    } catch (err) {
      return sendError(req, res, err);
    }

    const run = (handlers: RequestHandler[], i = 0): void => {
      if (i === handlers.length) return this.forward(req, res, next);
      handlers[i](req, res, (err?: unknown) => (err ? next(err) : run(handlers, i + 1)));
    };
    const limits = [this.globalLimit];
    if (match.path === '/auth/login') limits.push(this.loginLimit);
    if (match.path === '/auth/signup') limits.push(this.signupLimit);
    run(limits);
  }

  /** Verifies the RS256 access token with the public key: no call to identity-service per request. */
  private authenticate(req: Request): Actor {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw AppException.unauthenticated('Please log in');
    try {
      const claims = jwt.verify(token, this.config.JWT_PUBLIC_KEY_B64, {
        algorithms: ['RS256'],
        issuer: ACCESS_TOKEN_ISSUER,
        audience: ACCESS_TOKEN_AUDIENCE,
      }) as AccessClaims;
      if (!claims.sub || !Object.values(Role).includes(claims.role)) throw new Error('bad claims');
      return { userId: claims.sub, role: claims.role, name: claims.name ?? '' };
    } catch {
      throw AppException.unauthenticated('Your session has expired. Please log in again.');
    }
  }

  /** Replaces the user's token with a 60-second internal token for the target service. */
  private forward(req: GatewayRequest, res: Response, next: NextFunction): void {
    const rule = req.rule!;
    const requestId = req.id === undefined ? undefined : String(req.id);
    req.headers.authorization = `Bearer ${this.tokens.sign(rule.target, req.actor, requestId)}`;
    if (requestId) req.headers[REQUEST_ID_HEADER] = requestId;
    // The refresh cookie only matters to identity-service's auth routes.
    if (!rule.label.startsWith('/auth')) delete req.headers.cookie;
    this.proxies[rule.target](req as Request, res, next);
  }

  private proxy(name: ServiceName, target: string): RequestHandler {
    return createProxyMiddleware<Request, Response>({
      target,
      changeOrigin: false,
      xfwd: true,
      proxyTimeout: 10_000,
      timeout: 10_000,
      pathRewrite: (_path, req) => req.originalUrl.slice(API_PREFIX.length),
      on: {
        error: (err, req, res) => {
          this.logger.warn({ target: name, err: err.message }, 'Upstream unavailable');
          const response = res as Response;
          if (!response.headersSent)
            sendError(req as GatewayRequest, response, AppException.upstream(name));
        },
      },
    });
  }
}
