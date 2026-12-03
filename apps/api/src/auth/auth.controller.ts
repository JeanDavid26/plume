import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import { AuthProvider, toCurrentUser, type CurrentUser, type User } from '@plume/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AuthService } from './auth.service';
import { PROVIDERS } from './providers';
import { AuthUser, Public, SESSION_COOKIE, SessionGuard } from './session.guard';
import { readCookie, safeReturnTo } from './tokens';

const STATE_COOKIE = 'plume_oauth_state';
const providerPipe = new ZodValidationPipe(AuthProvider);
const TestLoginRequest = z.object({ name: z.string().trim().min(1).max(100) });

export interface ProvidersResponse {
  providers: { id: AuthProvider; label: string }[];
  testLogin: boolean;
}

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly auth: AuthService) {}

  private cookieOptions(maxAgeMs: number, path = '/'): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.auth.config.publicUrl.startsWith('https://'),
      path,
      maxAge: maxAgeMs,
    };
  }

  private async openSession(res: Response, user: User): Promise<void> {
    const { token, expiresAt } = await this.auth.createSession(user.id);
    res.cookie(SESSION_COOKIE, token, this.cookieOptions(expiresAt.getTime() - Date.now()));
  }

  /** Boutons à afficher sur la page de connexion. */
  @Public()
  @Get('providers')
  providers(): ProvidersResponse {
    return {
      providers: this.auth.availableProviders().map((id) => ({ id, label: PROVIDERS[id].label })),
      testLogin: this.auth.config.testLogin,
    };
  }

  @Public()
  @Get(':provider/start')
  async start(
    @Param('provider', providerPipe) provider: AuthProvider,
    @Query('returnTo') returnTo: unknown,
    @Res() res: Response,
  ): Promise<void> {
    const { url, state } = await this.auth.startLogin(provider, safeReturnTo(returnTo));
    // Lie la connexion à ce navigateur : le retour doit présenter le même `state`
    res.cookie(STATE_COOKIE, state, this.cookieOptions(10 * 60 * 1000, '/api/auth'));
    res.redirect(302, url);
  }

  @Public()
  @Get(':provider/callback')
  async callback(
    @Param('provider', providerPipe) provider: AuthProvider,
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const loginUrl = (error: string) =>
      `${this.auth.config.publicUrl}/login?error=${encodeURIComponent(error)}`;
    res.clearCookie(STATE_COOKIE, { path: '/api/auth' });
    const expected = readCookie(req.headers.cookie, STATE_COOKIE);
    if (typeof code !== 'string' || typeof state !== 'string' || !code) {
      // Refus sur l'écran du fournisseur, ou retour incomplet
      return res.redirect(302, loginUrl('cancelled'));
    }
    if (!expected || expected !== state) return res.redirect(302, loginUrl('state'));
    try {
      const { user, returnTo } = await this.auth.finishLogin(provider, code, state);
      await this.openSession(res, user);
      res.redirect(302, `${this.auth.config.publicUrl}${returnTo}`);
    } catch (error) {
      this.logger.warn(`Connexion ${provider} échouée : ${(error as Error).message}`);
      res.redirect(302, loginUrl('failed'));
    }
  }

  @UseGuards(SessionGuard)
  @Get('me')
  me(@AuthUser() user: User): CurrentUser {
    return toCurrentUser(user);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (token) await this.auth.deleteSession(token);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  /** Connexion sans fournisseur (tests automatisés). N'existe que si PLUME_TEST_LOGIN=1. */
  @Public()
  @Post('test-login')
  async testLogin(
    @Body(new ZodValidationPipe(TestLoginRequest)) body: z.infer<typeof TestLoginRequest>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CurrentUser> {
    if (!this.auth.config.testLogin) throw new NotFoundException();
    const user = await this.auth.upsertUser('github', {
      providerUserId: `test:${body.name}`,
      name: body.name,
      email: null,
      avatarUrl: null,
    });
    await this.openSession(res, user);
    return toCurrentUser(user);
  }
}
