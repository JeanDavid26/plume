import { CurrentUser } from '@plume/shared';
import { ApiError, createApi, type Fetch } from '../api/client.js';

/** Dernier utilisateur connecté sur ce navigateur : permet d'ouvrir l'app hors ligne. */
const LAST_USER_KEY = 'plume-last-user';

function readLastUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(LAST_USER_KEY);
    return raw ? CurrentUser.parse(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLastUser(user: CurrentUser | null): void {
  try {
    if (user) localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(LAST_USER_KEY);
  } catch {
    // Stockage indisponible : l'app marche, sans ouverture hors ligne
  }
}

class Session {
  user = $state.raw<CurrentUser | null>(null);
}

/** Utilisateur connecté, connu de toute l'application. */
export const session = new Session();

export type SessionResult =
  { status: 'signed-in'; user: CurrentUser; offline: boolean } | { status: 'signed-out' };

/**
 * Qui est connecté ? Demande à l'API ; si elle est injoignable, reprend le dernier
 * utilisateur de ce navigateur pour continuer à écrire hors ligne.
 */
export async function loadSession(fetchFn: Fetch = fetch): Promise<SessionResult> {
  try {
    const user = await createApi(fetchFn).getMe();
    writeLastUser(user);
    session.user = user;
    return { status: 'signed-in', user, offline: false };
  } catch (error) {
    if (error instanceof ApiError && error.isNetworkError) {
      const last = readLastUser();
      if (last) {
        session.user = last;
        return { status: 'signed-in', user: last, offline: true };
      }
    }
    if (error instanceof ApiError && !error.isUnauthorized && !error.isNetworkError) throw error;
    session.user = null;
    return { status: 'signed-out' };
  }
}

/** Oublie l'utilisateur côté navigateur (après déconnexion). Ses brouillons restent à lui. */
export function forgetSession(): void {
  writeLastUser(null);
  session.user = null;
}

/** Chemin de retour après connexion : uniquement un chemin interne. */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\'))
    return '/';
  if (value === '/login' || value.startsWith('/login?')) return '/';
  return value;
}

/** Adresse de la page de connexion, avec le chemin où revenir. */
export function loginUrl(returnTo: string): string {
  const back = safeReturnTo(returnTo);
  return back === '/' ? '/login' : `/login?returnTo=${encodeURIComponent(back)}`;
}
