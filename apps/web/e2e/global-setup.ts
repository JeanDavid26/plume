import { request, type FullConfig } from '@playwright/test';

/** Ouvre une session de test et l'enregistre : chaque test démarre connecté. */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const { baseURL, storageState } = config.projects[0]!.use;
  const context = await request.newContext({ baseURL });
  const res = await context.post('/api/auth/test-login', { data: { name: 'Testeur' } });
  if (!res.ok()) throw new Error(`Connexion de test refusée : ${res.status()}`);
  await context.storageState({ path: storageState as string });
  await context.dispose();
}
