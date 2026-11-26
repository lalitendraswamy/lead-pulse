import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Actor, AuthResponse, CONFIG, CurrentActor, UserDto } from '../common';
import { IdentityConfig } from '../config/config';
import { AuthService, SessionResult } from './auth.service';
import { LoginDto, SignupDto } from './dto/auth.dto';
import {
  assertCsrfHeader,
  clearRefreshCookie,
  clientMeta,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie';

/** Public session routes (reached through the gateway). */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(CONFIG) private readonly config: IdentityConfig,
  ) {}

  @Post('signup')
  @HttpCode(201)
  async signup(
    @Body() dto: SignupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.respond(res, await this.auth.signup(dto, clientMeta(req)));
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.respond(res, await this.auth.login(dto, clientMeta(req)));
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    assertCsrfHeader(req);
    try {
      return this.respond(res, await this.auth.refresh(readRefreshCookie(req), clientMeta(req)));
    } catch (err) {
      clearRefreshCookie(res, this.config.COOKIE_SECURE);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    assertCsrfHeader(req);
    await this.auth.logout(readRefreshCookie(req));
    clearRefreshCookie(res, this.config.COOKIE_SECURE);
  }

  @Post('logout-all')
  @HttpCode(204)
  async logoutAll(
    @CurrentActor() actor: Actor,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logoutAll(actor.userId);
    clearRefreshCookie(res, this.config.COOKIE_SECURE);
  }

  @Get('me')
  me(@CurrentActor() actor: Actor): Promise<UserDto> {
    return this.auth.me(actor.userId);
  }

  private respond(res: Response, session: SessionResult): AuthResponse {
    setRefreshCookie(
      res,
      session.refresh.raw,
      session.refresh.expiresAt,
      this.config.COOKIE_SECURE,
    );
    res.setHeader('Cache-Control', 'no-store');
    return session.body;
  }
}
