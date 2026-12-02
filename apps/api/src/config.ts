export interface AppConfig {
  port: number;
  mongoUri: string;
  review: ReviewConfig;
}

/** Relecture par Claude Code (`claude -p`), avec le compte connecté sur la machine. */
export interface ReviewConfig {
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
      claudeBin: env.PLUME_CLAUDE_BIN ?? 'claude',
      model: env.PLUME_REVIEW_MODEL ?? 'sonnet',
      timeoutMs: Number(env.PLUME_REVIEW_TIMEOUT_MS ?? 180_000),
      apiUrl: env.PLUME_API_URL,
    },
  };
}
