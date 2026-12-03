import { createHash, randomBytes } from 'node:crypto';

/** Jeton aléatoire, sûr dans une URL ou un cookie. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Empreinte stockée en base à la place du jeton. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

/** Défi PKCE (S256) dérivé du vérificateur. */
export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

/** Lit un cookie dans l'en-tête `Cookie` (sans dépendance supplémentaire). */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/**
 * Chemin de retour après connexion : uniquement un chemin interne (`/…`, pas `//…` ni une URL),
 * pour ne jamais rediriger vers un autre site.
 */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  if (value.includes('\\') || /[\r\n]/.test(value)) return '/';
  return value.slice(0, 500);
}
