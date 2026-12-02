export interface AppConfig {
  port: number;
  mongoUri: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.API_PORT ?? 3000),
    mongoUri:
      env.MONGO_URI ?? 'mongodb://localhost:27017/plume?replicaSet=rs0&directConnection=true',
  };
}
