import { Schema } from 'mongoose';
import type { AuthProvider } from '@plume/shared';

export const USER_MODEL = 'User';
export const SESSION_MODEL = 'Session';
export const OAUTH_STATE_MODEL = 'OAuthState';

export interface UserDoc {
  _id: string;
  provider: AuthProvider;
  providerUserId: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = new Schema<UserDoc>(
  {
    _id: { type: String, required: true },
    provider: { type: String, required: true },
    providerUserId: { type: String, required: true },
    name: { type: String, default: '' },
    email: { type: String, default: null },
    avatarUrl: { type: String, default: null },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: 'users', versionKey: false },
);

// Un compte par identité chez un fournisseur
UserSchema.index({ provider: 1, providerUserId: 1 }, { unique: true });

/** Session de connexion. Seule l'empreinte du jeton est stockée, jamais le jeton. */
export interface SessionDoc {
  _id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
}

export const SessionSchema = new Schema<SessionDoc>(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    createdAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'sessions', versionKey: false },
);

// MongoDB supprime les sessions expirées
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
SessionSchema.index({ userId: 1 });

/** Connexion OAuth en cours : `state` anti-falsification et vérificateur PKCE (10 minutes). */
export interface OAuthStateDoc {
  _id: string;
  provider: AuthProvider;
  codeVerifier: string;
  returnTo: string;
  expiresAt: Date;
}

export const OAuthStateSchema = new Schema<OAuthStateDoc>(
  {
    _id: { type: String, required: true },
    provider: { type: String, required: true },
    codeVerifier: { type: String, required: true },
    returnTo: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'oauth_states', versionKey: false },
);

OAuthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const API_TOKEN_MODEL = 'ApiToken';

/** Jeton personnel : seule son empreinte est stockée, avec son début pour le reconnaître. */
export interface ApiTokenDoc {
  _id: string;
  ownerId: string;
  name: string;
  hash: string;
  hint: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

export const ApiTokenSchema = new Schema<ApiTokenDoc>(
  {
    _id: { type: String, required: true },
    ownerId: { type: String, required: true },
    name: { type: String, required: true },
    hash: { type: String, required: true },
    hint: { type: String, required: true },
    createdAt: { type: Date, required: true },
    lastUsedAt: { type: Date, default: null },
  },
  { collection: 'api_tokens', versionKey: false },
);

ApiTokenSchema.index({ hash: 1 }, { unique: true });
ApiTokenSchema.index({ ownerId: 1, createdAt: 1 });
