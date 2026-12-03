import { defineConfig } from '@playwright/test';

// Ports distincts de `pnpm dev` (3000 / 5173). Le front est servi par `vite preview`
// (build de production) : Vite refuse un second serveur de dev sur le même projet.
const API_PORT = 3100;
const WEB_PORT = 5174;
// 127.0.0.1 plutôt que localhost : le client HTTP de Playwright peut mettre plusieurs
// secondes à établir une connexion vers « localhost » selon la configuration réseau.
const HOST = '127.0.0.1';
export const AUTH_STATE = 'e2e/.auth/state.json';

export default defineConfig({
  testDir: 'e2e',
  // Connexion de test une fois pour toutes, session partagée par les tests (storageState)
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  reporter: [['list']],
  use: {
    baseURL: `http://${HOST}:${WEB_PORT}`,
    // Chrome installé sur la machine : pas de navigateur à télécharger
    channel: 'chrome',
    trace: 'retain-on-failure',
    storageState: AUTH_STATE,
  },
  webServer: [
    {
      command: 'pnpm --filter @plume/api e2e:server',
      url: `http://${HOST}:${API_PORT}/api/health`,
      env: { API_PORT: String(API_PORT) },
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: `pnpm exec vite build && pnpm exec vite preview --host ${HOST} --port ${WEB_PORT} --strictPort`,
      url: `http://${HOST}:${WEB_PORT}`,
      env: { API_URL: `http://${HOST}:${API_PORT}` },
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
