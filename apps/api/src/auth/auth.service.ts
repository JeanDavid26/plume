import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { newId, type AuthProvider, type User } from '@plume/shared';
import type { AuthConfig } from '../config';
import { toIso } from '../common/dates';
import {
  OAUTH_STATE_MODEL,
  SESSION_MODEL,
  USER_MODEL,
  type OAuthStateDoc,
  type SessionDoc,
  type UserDoc,
} from './auth.schema';
import { LegacyMigration } from './legacy-migration';
import { OAuthError, PROVIDERS, type HttpFetch, type ProviderProfile } from './providers';
import { hashToken, pkceChallenge, randomToken } from './tokens';

export const AUTH_CONFIG = Symbol('AUTH_CONFIG');
export const OAUTH_HTTP = Symbol('OAUTH_HTTP');

const STATE_TTL_MS = 10 * 60 * 1000;

export function userFromDoc(doc: UserDoc): User {
  return {
    id: doc._id,
    provider: doc.provider,
    providerUserId: doc.providerUserId,
    name: doc.name,
    email: doc.email,
    avatarUrl: doc.avatarUrl,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(USER_MODEL) private readonly users: Model<UserDoc>,
    @InjectModel(SESSION_MODEL) private readonly sessions: Model<SessionDoc>,
    @InjectModel(OAUTH_STATE_MODEL) private readonly states: Model<OAuthStateDoc>,
    @Inject(AUTH_CONFIG) readonly config: AuthConfig,
    @Inject(OAUTH_HTTP) private readonly http: HttpFetch,
    private readonly migration: LegacyMigration,
  ) {}

  /** Fournisseurs dont les identifiants sont renseignés. */
  availableProviders(): AuthProvider[] {
    return (['github', 'google'] as const).filter((p) => this.config[p] !== null);
  }

  redirectUri(provider: AuthProvider): string {
    return `${this.config.publicUrl}/api/auth/${provider}/callback`;
  }

  private client(provider: AuthProvider) {
    const client = this.config[provider];
    if (!client)
      throw new NotFoundException(`Connexion ${PROVIDERS[provider].label} non configurée`);
    return client;
  }

  /** Prépare la redirection vers le fournisseur ; `state` est aussi posé en cookie par l'appelant. */
  async startLogin(
    provider: AuthProvider,
    returnTo: string,
  ): Promise<{ url: string; state: string }> {
    const client = this.client(provider);
    const state = randomToken();
    const codeVerifier = randomToken(48);
    await this.states.create({
      _id: state,
      provider,
      codeVerifier,
      returnTo,
      expiresAt: new Date(Date.now() + STATE_TTL_MS),
    });
    const url = PROVIDERS[provider].authorizeUrl({
      client,
      redirectUri: this.redirectUri(provider),
      state,
      codeChallenge: pkceChallenge(codeVerifier),
    });
    return { url, state };
  }

  /** Retour du fournisseur : vérifie `state` (usage unique), lit l'identité, crée ou met à jour le compte. */
  async finishLogin(
    provider: AuthProvider,
    code: string,
    state: string,
  ): Promise<{ user: User; returnTo: string }> {
    const client = this.client(provider);
    const pending = await this.states
      .findOneAndDelete({ _id: state, provider, expiresAt: { $gt: new Date() } })
      .lean();
    if (!pending) throw new OAuthError('Connexion expirée ou invalide');
    const profile = await PROVIDERS[provider].fetchProfile({
      client,
      redirectUri: this.redirectUri(provider),
      code,
      codeVerifier: pending.codeVerifier,
      http: this.http,
    });
    return { user: await this.upsertUser(provider, profile), returnTo: pending.returnTo };
  }

  /**
   * Compte de cette identité, créé à la première connexion ; nom, email et avatar suivent le
   * fournisseur. Le tout premier compte reçoit les données d'avant l'authentification.
   */
  async upsertUser(provider: AuthProvider, profile: ProviderProfile): Promise<User> {
    const now = new Date();
    const doc = await this.users
      .findOneAndUpdate(
        { provider, providerUserId: profile.providerUserId },
        {
          $set: {
            name: profile.name,
            email: profile.email,
            avatarUrl: profile.avatarUrl,
            updatedAt: now,
          },
          $setOnInsert: { _id: newId('user'), createdAt: now },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean();
    const user = userFromDoc(doc!);
    // Créé par cet appel : sa date de création est celle posée par $setOnInsert
    if (doc!.createdAt.getTime() === now.getTime()) {
      // Nouveau compte : ne fait rien si un autre compte a déjà reçu les données
      await this.migration.claimFor(user.id);
    }
    return user;
  }

  async createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.config.sessionTtlDays * 24 * 3600 * 1000);
    await this.sessions.create({ _id: hashToken(token), userId, createdAt: now, expiresAt });
    return { token, expiresAt };
  }

  async userForToken(token: string): Promise<User | null> {
    const session = await this.sessions
      .findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } })
      .lean();
    if (!session) return null;
    const user = await this.users.findById(session.userId).lean();
    return user ? userFromDoc(user) : null;
  }

  async userById(id: string): Promise<User | null> {
    const user = await this.users.findById(id).lean();
    return user ? userFromDoc(user) : null;
  }

  async deleteSession(token: string): Promise<void> {
    await this.sessions.deleteOne({ _id: hashToken(token) });
  }
}
