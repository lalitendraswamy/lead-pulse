import {
  CanActivate,
  createParamDecorator,
  DynamicModule,
  ExecutionContext,
  Global,
  Injectable,
  Module,
  SetMetadata,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import type { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { Role, ServiceName } from '../constants/enums';
import { TOKEN_TTL } from '../constants/limits';
import { AppException } from '../errors/app.exception';

/** The end user a request is made for, as vouched for by the gateway. */
export interface Actor {
  userId: string;
  role: Role;
  name: string;
}

export interface InternalClaims {
  iss: ServiceName;
  aud: ServiceName;
  sub?: string;
  role?: Role;
  name?: string;
  rid?: string;
}

export interface InternalRequest extends Request {
  actor?: Actor;
  caller?: ServiceName;
}

export const INTERNAL_AUTH_OPTIONS = Symbol('INTERNAL_AUTH_OPTIONS');

export interface InternalAuthOptions {
  self: ServiceName;
  secret: string;
}

/**
 * Signs and verifies the short-lived HS256 tokens services use with each other.
 * The gateway signs one per request carrying the end user; services sign their own for
 * service-to-service calls, still carrying the user when acting for one.
 */
@Injectable()
export class InternalTokenService {
  constructor(private readonly options: InternalAuthOptions) {}

  get self(): ServiceName {
    return this.options.self;
  }

  sign(audience: ServiceName, actor?: Actor, requestId?: string): string {
    const claims: Omit<InternalClaims, 'iss' | 'aud'> = {
      sub: actor?.userId,
      role: actor?.role,
      name: actor?.name,
      rid: requestId,
    };
    return jwt.sign(claims, this.options.secret, {
      algorithm: 'HS256',
      issuer: this.options.self,
      audience,
      expiresIn: TOKEN_TTL.internalSeconds,
    });
  }

  verify(token: string): InternalClaims {
    try {
      return jwt.verify(token, this.options.secret, {
        algorithms: ['HS256'],
        audience: this.options.self,
      }) as InternalClaims;
    } catch {
      throw AppException.unauthenticated('Invalid internal token');
    }
  }
}

const PUBLIC_KEY = 'lp:public';
const CALLERS_KEY = 'lp:callers';
const ROLES_KEY = 'lp:roles';

/** Health and metrics endpoints: no internal token needed (services bind to localhost). */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

/** Which services may call this route. Defaults to the gateway only. */
export const AllowCallers = (...callers: ServiceName[]) => SetMetadata(CALLERS_KEY, callers);

/** Which end-user roles may call this route (checked again here even though the gateway checked). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class InternalAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: InternalTokenService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;

    const req = context.switchToHttp().getRequest<InternalRequest>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw AppException.unauthenticated('Missing internal token');

    const claims = this.tokens.verify(token);
    const allowed = this.reflector.getAllAndOverride<ServiceName[]>(CALLERS_KEY, targets) ?? [
      ServiceName.GATEWAY,
    ];
    if (!allowed.includes(claims.iss)) {
      throw AppException.notPermitted(`${claims.iss} may not call this route`);
    }
    req.caller = claims.iss;
    if (claims.sub && claims.role) {
      req.actor = { userId: claims.sub, role: claims.role, name: claims.name ?? '' };
    }

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);
    if (roles?.length) {
      if (!req.actor) throw AppException.unauthenticated();
      if (!roles.includes(req.actor.role)) throw AppException.notPermitted();
    }
    return true;
  }
}

/** The end user the request acts for. Throws if the route was called without one. */
export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext): Actor => {
  const req = ctx.switchToHttp().getRequest<InternalRequest>();
  if (!req.actor) throw AppException.unauthenticated();
  return req.actor;
});

export const RequestId = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<InternalRequest>();
  return String((req as { id?: unknown }).id ?? req.headers['x-request-id'] ?? '');
});

@Global()
@Module({})
export class InternalAuthModule {
  static forService(options: InternalAuthOptions): DynamicModule {
    return {
      module: InternalAuthModule,
      providers: [
        { provide: InternalTokenService, useValue: new InternalTokenService(options) },
        { provide: APP_GUARD, useClass: InternalAuthGuard },
      ],
      exports: [InternalTokenService],
    };
  }
}
