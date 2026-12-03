import {
  createParamDecorator,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { User } from '@plume/shared';
import { AuthService } from './auth.service';
import { readCookie } from './tokens';

export const SESSION_COOKIE = 'plume_session';
const IS_PUBLIC = 'plume:public';

export interface AuthedRequest extends Request {
  user?: User;
}

/** Route accessible sans être connecté. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Utilisateur connecté (posé par SessionGuard). */
export const AuthUser = createParamDecorator((_: unknown, context: ExecutionContext): User => {
  const user = context.switchToHttp().getRequest<AuthedRequest>().user;
  if (!user) throw new UnauthorizedException('Connexion requise');
  return user;
});

/** Exige une session valide (cookie `plume_session`), sauf sur les routes `@Public()`. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const user = token ? await this.auth.userForToken(token) : null;
    if (!user) throw new UnauthorizedException('Connexion requise');
    request.user = user;
    return true;
  }
}
