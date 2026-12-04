import { Injectable } from '@nestjs/common';
import { hashToken, randomToken } from './tokens';

export interface ReviewGrant {
  userId: string;
  essayId: string;
  /** Section relue : le serveur MCP ne donne accès qu'à elle. */
  sectionId: string;
  expiresAt: number;
}

/**
 * Jetons des relectures : l'API lance elle-même le serveur MCP (`claude -p`) et lui passe un
 * jeton limité à l'essai relu, valable le temps de la relecture. Gardés en mémoire : ils ne
 * servent qu'aux processus lancés par cette instance de l'API.
 */
@Injectable()
export class ReviewTokens {
  private readonly grants = new Map<string, ReviewGrant>();

  issue(scope: { userId: string; essayId: string; sectionId: string }, ttlMs: number): string {
    this.purge();
    const token = randomToken();
    this.grants.set(hashToken(token), { ...scope, expiresAt: Date.now() + ttlMs });
    return token;
  }

  resolve(token: string): ReviewGrant | null {
    const grant = this.grants.get(hashToken(token));
    return grant && grant.expiresAt > Date.now() ? grant : null;
  }

  revoke(token: string): void {
    this.grants.delete(hashToken(token));
  }

  private purge(): void {
    const now = Date.now();
    for (const [key, grant] of this.grants) if (grant.expiresAt <= now) this.grants.delete(key);
  }
}
