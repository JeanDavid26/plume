import { z } from 'zod';
import { IsoDate, UserId } from './common.js';

/** Fournisseurs de connexion (OAuth). */
export const AuthProvider = z.enum(['github', 'google']);
export type AuthProvider = z.infer<typeof AuthProvider>;

/**
 * Compte Plume, créé à la première connexion chez un fournisseur.
 * Un compte par couple (fournisseur, identifiant chez le fournisseur) : pas de fusion par email.
 */
export const User = z.object({
  id: UserId,
  provider: AuthProvider,
  /** Identifiant stable chez le fournisseur (l'email peut changer). */
  providerUserId: z.string().min(1).max(200),
  name: z.string().max(200),
  email: z.email().nullable(),
  avatarUrl: z.url().nullable(),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type User = z.infer<typeof User>;

/** Utilisateur connecté, tel que le front le voit (GET /api/auth/me). */
export const CurrentUser = User.pick({
  id: true,
  provider: true,
  name: true,
  email: true,
  avatarUrl: true,
});
export type CurrentUser = z.infer<typeof CurrentUser>;

export function toCurrentUser(user: User): CurrentUser {
  return {
    id: user.id,
    provider: user.provider,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
  };
}
