import {
  createParamDecorator,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { isPersonalToken, type User } from '@plume/shared';
import { ApiTokensService } from './api-tokens.service';
import { AuthService } from './auth.service';
import { ReviewTokens } from './review-tokens';
import { readCookie } from './tokens';

export const SESSION_COOKIE = 'plume_session';
const IS_PUBLIC = 'plume:public';
const REVIEW_ACCESS = 'plume:review-access';

export interface AuthedRequest extends Request {
  user?: User;
  /** Jeton de relecture interne : essai et section auxquels il donne accès. */
  reviewScope?: { essayId: string; sectionId: string };
}

/** Route accessible sans être connecté. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Route ouverte aux jetons : jeton de relecture interne (limité à l'essai relu) et jeton
 * personnel (tous les essais de son propriétaire). Ce sont les routes de la relecture : lire
 * un essai, ses indices et le carnet, ajouter un indice.
 */
export const ReviewAccess = () => SetMetadata(REVIEW_ACCESS, true);

/** Utilisateur connecté (posé par SessionGuard). */
export const AuthUser = createParamDecorator((_: unknown, context: ExecutionContext): User => {
  const user = context.switchToHttp().getRequest<AuthedRequest>().user;
  if (!user) throw new UnauthorizedException('Connexion requise');
  return user;
});

/** Essai visé par une requête : paramètre `:id` des routes d'essai, `essayId` en query ou corps. */
function targetEssayId(request: Request): string | undefined {
  const path = request.originalUrl.split('?')[0] ?? '';
  const essayRoute = /\/essays\/([^/]+)/.exec(path)?.[1];
  const query = request.query?.essayId;
  const body = (request.body as { essayId?: unknown } | undefined)?.essayId;
  for (const value of [essayRoute, query, body]) if (typeof value === 'string') return value;
  return undefined;
}

/**
 * Garde global. Exige une session (cookie `plume_session`), sauf sur les routes `@Public()`.
 * Les routes `@ReviewAccess()` acceptent aussi un jeton (`Authorization: Bearer`) : jeton
 * personnel (`plume_…`), ou jeton d'une relecture, seulement pour l'essai relu.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reviewTokens: ReviewTokens,
    private readonly apiTokens: ApiTokensService,
    private readonly reflector: Reflector,
  ) {}

  private flag(key: string, context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean>(key, [context.getHandler(), context.getClass()]) ??
      false
    );
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.flag(IS_PUBLIC, context)) return true;
    const request = context.switchToHttp().getRequest<AuthedRequest>();

    const bearer = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
    if (bearer && isPersonalToken(bearer)) {
      const ownerId = await this.apiTokens.resolve(bearer);
      const user = ownerId ? await this.auth.userById(ownerId) : null;
      if (!user) throw new UnauthorizedException('Jeton invalide ou révoqué');
      if (!this.flag(REVIEW_ACCESS, context)) {
        throw new ForbiddenException('Jeton personnel : route non autorisée');
      }
      request.user = user;
      return true;
    }

    if (bearer) {
      const grant = this.reviewTokens.resolve(bearer);
      if (!grant) throw new UnauthorizedException('Jeton de relecture invalide ou expiré');
      if (!this.flag(REVIEW_ACCESS, context)) {
        throw new ForbiddenException('Jeton de relecture : route non autorisée');
      }
      const essayId = targetEssayId(request);
      if (essayId !== undefined && essayId !== grant.essayId) {
        throw new ForbiddenException('Jeton de relecture : autre essai');
      }
      const user = await this.auth.userById(grant.userId);
      if (!user) throw new UnauthorizedException('Jeton de relecture invalide');
      request.user = user;
      request.reviewScope = { essayId: grant.essayId, sectionId: grant.sectionId };
      return true;
    }

    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const user = token ? await this.auth.userForToken(token) : null;
    if (!user) throw new UnauthorizedException('Connexion requise');
    request.user = user;
    return true;
  }
}
