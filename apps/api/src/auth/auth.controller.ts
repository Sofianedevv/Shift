import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type Login,
  loginSchema,
  REFRESH_COOKIE,
  type Register,
  registerSchema,
  type User,
} from '@shift/shared';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { JwtAuthGuard } from './auth.guards.js';
import { AuthService } from './auth.service.js';
import { readCookie, type SessionTokens, writeSession } from './session-cookies.js';
import { UserId } from './user-id.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Ouvre aussi la session : s'inscrire suffit pour continuer. */
  @Post('register')
  @Throttle({ default: { limit: 10 } })
  async register(
    @Body({ schema: registerSchema }) body: Register,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<User> {
    const user = await this.auth.register(body);
    this.write(response, await this.auth.openSession(user.id));
    return user;
  }

  /** Limité aussi par compte visé, dans `AppModule`. */
  @Post('login')
  @Throttle({ default: { limit: 10 } })
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: Login,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<User> {
    const user = await this.auth.login(body);
    this.write(response, await this.auth.openSession(user.id));
    return user;
  }

  @Post('refresh')
  @HttpCode(204)
  async refresh(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const tokens = await this.auth.refresh(readCookie(request, REFRESH_COOKIE));
    this.write(response, tokens);
    if (!tokens) throw new UnauthorizedException('Votre session a expiré. Reconnectez-vous.');
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    await this.auth.closeSession(readCookie(request, REFRESH_COOKIE));
    this.write(response, null);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@UserId() userId: string): Promise<User> {
    return this.auth.me(userId);
  }

  private write(response: ServerResponse, tokens: SessionTokens | null): void {
    writeSession(response, tokens, this.env.WEB_ORIGIN.startsWith('https:'));
  }
}
