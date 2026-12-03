import { z } from 'zod';
import { ApiTokenId, IsoDate } from './common.js';

/**
 * Jetons personnels : un utilisateur les crée pour brancher son propre Claude (Claude Code)
 * sur le serveur MCP de Plume. Ils ne servent qu'à la relecture : lire ses essais et son
 * carnet, ajouter des indices. Jamais à modifier le texte.
 */

/** Début de chaque jeton personnel : le distingue des jetons de relecture internes. */
export const API_TOKEN_PREFIX = 'plume_';

/** Nombre de caractères du jeton gardés pour le reconnaître dans la liste (préfixe compris). */
export const API_TOKEN_HINT_LENGTH = 12;

export const API_TOKEN_NAME_MAX = 60;

export const ApiToken = z.object({
  id: ApiTokenId,
  name: z.string().trim().min(1).max(API_TOKEN_NAME_MAX),
  /** Début du jeton (`plume_AbCd12`), pour reconnaître lequel est lequel. */
  hint: z.string().startsWith(API_TOKEN_PREFIX).max(API_TOKEN_HINT_LENGTH),
  createdAt: IsoDate,
  lastUsedAt: IsoDate.nullable(),
});
export type ApiToken = z.infer<typeof ApiToken>;

export const CreateApiTokenRequest = z.object({
  name: z.string().trim().min(1).max(API_TOKEN_NAME_MAX),
});
export type CreateApiTokenRequest = z.infer<typeof CreateApiTokenRequest>;

/** Réponse à la création : le jeton complet, montré une seule fois. */
export const CreatedApiToken = ApiToken.extend({
  token: z.string().startsWith(API_TOKEN_PREFIX),
});
export type CreatedApiToken = z.infer<typeof CreatedApiToken>;

/** Vrai si la valeur a la forme d'un jeton personnel (et non d'un jeton de relecture interne). */
export function isPersonalToken(value: string): boolean {
  return value.startsWith(API_TOKEN_PREFIX) && value.length > API_TOKEN_HINT_LENGTH;
}

/** Début affiché d'un jeton. */
export function apiTokenHint(token: string): string {
  return token.slice(0, API_TOKEN_HINT_LENGTH);
}
