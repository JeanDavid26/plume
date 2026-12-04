export interface AppConfig {
  port: number;
  mongoUri: string;
  review: ReviewConfig;
  auth: AuthConfig;
}

/** Connexion OAuth. Un fournisseur sans identifiants n'est pas proposé. */
export interface AuthConfig {
  /** Adresse publique du front : les retours OAuth arrivent sur `<publicUrl>/api/auth/…`. */
  publicUrl: string;
  github: OAuthClientConfig | null;
  google: OAuthClientConfig | null;
  sessionTtlDays: number;
  /** Connexion sans fournisseur, pour les tests uniquement (PLUME_TEST_LOGIN=1). */
  testLogin: boolean;
}

export interface OAuthClientConfig {
  clientId: string;
  clientSecret: string;
}

function oauthClient(id: string | undefined, secret: string | undefined): OAuthClientConfig | null {
  return id && secret ? { clientId: id, clientSecret: secret } : null;
}

/** Relecture par Claude Code (`claude -p`), avec le compte connecté sur la machine. */
export interface ReviewConfig {
  /**
   * Bouton « Relire » : Claude Code lancé sur cette machine, avec le compte qui y est
   * connecté. À couper en production (PLUME_SERVER_REVIEW=0) : chacun branche alors son
   * propre Claude par un jeton personnel.
   */
  enabled: boolean;
  /** Exécutable de Claude Code. */
  claudeBin: string;
  /** Modèle des relectures : économe en quota par défaut. */
  model: string;
  timeoutMs: number;
  /** Adresse de l'API vue par le serveur MCP (défaut : 127.0.0.1 et le port de l'API). */
  apiUrl?: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.API_PORT ?? 3000),
    mongoUri:
      env.MONGO_URI ?? 'mongodb://localhost:27017/plume?replicaSet=rs0&directConnection=true',
    review: {
      enabled: env.PLUME_SERVER_REVIEW !== '0',
      claudeBin: env.PLUME_CLAUDE_BIN ?? 'claude',
      model: env.PLUME_REVIEW_MODEL ?? 'sonnet',
      timeoutMs: Number(env.PLUME_REVIEW_TIMEOUT_MS ?? 180_000),
      apiUrl: env.PLUME_API_URL,
    },
    auth: {
      publicUrl: (env.PLUME_PUBLIC_URL ?? 'http://localhost:5173').replace(/\/+$/, ''),
      github: oauthClient(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET),
      google: oauthClient(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
      sessionTtlDays: Number(env.PLUME_SESSION_TTL_DAYS ?? 30),
      testLogin: env.PLUME_TEST_LOGIN === '1',
    },
  };
}
