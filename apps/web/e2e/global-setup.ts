import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { request, type FullConfig } from '@playwright/test';
import { ONBOARDING_KEY } from '../src/lib/onboarding/key.js';

/** Ouvre une session de test et l'enregistre : chaque test démarre connecté. */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const { baseURL, storageState } = config.projects[0]!.use;
  const context = await request.newContext({ baseURL });
  const res = await context.post('/api/auth/test-login', { data: { name: 'Testeur' } });
  if (!res.ok()) throw new Error(`Connexion de test refusée : ${res.status()}`);
  // Présentation de bienvenue déjà vue : elle ne gêne pas les autres tests
  const state = await context.storageState();
  state.origins.push({
    origin: new URL(baseURL!).origin,
    localStorage: [{ name: ONBOARDING_KEY, value: '1' }],
  });
  await mkdir(dirname(storageState as string), { recursive: true });
  await writeFile(storageState as string, JSON.stringify(state));
  await context.dispose();
}
