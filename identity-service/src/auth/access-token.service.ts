import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { TOKEN_TTL } from '../common';
import { User } from '../users/user.schema';

export const ACCESS_TOKEN_ISSUER = 'lead-pulse-identity';
export const ACCESS_TOKEN_AUDIENCE = 'lead-pulse-api';

/** Signs 15-minute RS256 access tokens. Only identity-service holds the private key. */
@Injectable()
export class AccessTokenService {
  constructor(private readonly privateKeyPem: string) {}

  sign(user: Pick<User, '_id' | 'role' | 'name'>): string {
    return jwt.sign({ role: user.role, name: user.name }, this.privateKeyPem, {
      algorithm: 'RS256',
      subject: user._id.toString(),
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: TOKEN_TTL.accessSeconds,
      jwtid: randomUUID(),
    });
  }
}
