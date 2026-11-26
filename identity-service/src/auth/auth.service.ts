import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import {
  AppException,
  AuthResponse,
  CONFIG,
  emailDomain,
  ErrorCode,
  InviteStatus,
  RevokeReason,
  Role,
  TOKEN_TTL,
  UserDto,
  UserStatus,
} from '../common';
import { IdentityConfig } from '../config/config';
import { InvitesRepository } from '../invites/invites.repository';
import { toUserDto } from '../users/user.mapper';
import { User } from '../users/user.schema';
import { UsersRepository } from '../users/users.repository';
import { AccessTokenService } from './access-token.service';
import { LoginDto, SignupDto } from './dto/auth.dto';
import { PasswordService } from './password.service';
import { ClientMeta, RefreshTokenService } from './refresh-token.service';

export interface SessionResult {
  body: AuthResponse;
  refresh: { raw: string; expiresAt: Date };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(CONFIG) private readonly config: IdentityConfig,
    @InjectConnection() private readonly connection: Connection,
    private readonly users: UsersRepository,
    private readonly invites: InvitesRepository,
    private readonly passwords: PasswordService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  assertAllowedDomain(email: string): void {
    if (!this.config.ALLOWED_EMAIL_DOMAINS.includes(emailDomain(email))) {
      throw new AppException(
        ErrorCode.EMAIL_DOMAIN_NOT_ALLOWED,
        `Only ${this.config.ALLOWED_EMAIL_DOMAINS.map((d) => `@${d}`).join(', ')} emails can sign up`,
      );
    }
  }

  /** New users are Employees, unless a Manager pre-assigned a role to their email. */
  async signup(dto: SignupDto, meta: ClientMeta): Promise<SessionResult> {
    this.assertAllowedDomain(dto.email);
    if (await this.users.findByEmail(dto.email)) {
      throw AppException.conflict('An account with this email already exists');
    }
    const passwordHash = await this.passwords.hash(dto.password);

    // User creation and invite acceptance commit together, or not at all.
    const user = await this.connection.transaction(async (session) => {
      const invite = await this.invites.findPendingByEmail(dto.email, session);
      const created = await this.users.create(
        {
          name: dto.name,
          email: dto.email,
          passwordHash,
          role: invite?.role ?? Role.EMPLOYEE,
          inviteId: invite?._id ?? null,
        },
        session,
      );
      if (invite) {
        await this.invites.updatePending(
          invite._id.toString(),
          { status: InviteStatus.ACCEPTED, acceptedUserId: created._id, acceptedAt: new Date() },
          session,
        );
      }
      return created;
    });

    this.logger.log(
      { event: 'user.signed_up', userId: user._id.toString(), role: user.role },
      'User signed up',
    );
    return this.startSession(user, meta);
  }

  async login(dto: LoginDto, meta: ClientMeta): Promise<SessionResult> {
    const user = await this.users.findByEmailWithPassword(dto.email);
    const valid = await this.passwords.verify(user?.passwordHash, dto.password);
    if (!user || !valid) {
      throw new AppException(ErrorCode.INVALID_CREDENTIALS, 'Email or password is incorrect');
    }
    if (user.status === UserStatus.DEACTIVATED) {
      throw new AppException(ErrorCode.ACCOUNT_DEACTIVATED, 'This account has been deactivated');
    }
    await this.users.updateById(user._id.toString(), { lastLoginAt: new Date() });
    return this.startSession(user, meta);
  }

  /** Rotates the refresh token and issues an access token carrying the user's current role. */
  async refresh(raw: string | undefined, meta: ClientMeta): Promise<SessionResult> {
    const rotated = await this.refreshTokens.rotate(raw, meta);
    const user = await this.users.findById(rotated.userId);
    if (!user || user.status === UserStatus.DEACTIVATED) {
      await this.refreshTokens.revokeFamily(rotated.familyId, RevokeReason.DEACTIVATED);
      throw new AppException(ErrorCode.ACCOUNT_DEACTIVATED, 'This account has been deactivated');
    }
    return {
      body: this.authBody(user),
      refresh: { raw: rotated.raw, expiresAt: rotated.expiresAt },
    };
  }

  logout(raw: string | undefined): Promise<void> {
    return this.refreshTokens.revokeFamilyOf(raw, RevokeReason.LOGOUT);
  }

  logoutAll(userId: string): Promise<void> {
    return this.refreshTokens.revokeAllForUser(userId, RevokeReason.LOGOUT_ALL);
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.users.findById(userId);
    if (!user) throw AppException.notFound('User');
    return toUserDto(user);
  }

  private async startSession(user: User, meta: ClientMeta): Promise<SessionResult> {
    const refresh = await this.refreshTokens.issue(user._id.toString(), meta);
    return { body: this.authBody(user), refresh };
  }

  private authBody(user: User): AuthResponse {
    return {
      accessToken: this.accessTokens.sign(user),
      tokenType: 'Bearer',
      expiresIn: TOKEN_TTL.accessSeconds,
      user: toUserDto(user),
    };
  }
}
