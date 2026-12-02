import { defineConfig } from '@playwright/test';

// Ports distincts de `pnpm dev` (3000 / 5173) pour pouvoir lancer les e2e en parallèle.
const API_PORT = 3100;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    // Chrome installé sur la machine : pas de navigateur à télécharger
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @plume/api e2e:server',
      url: `http://localhost:${API_PORT}/api/health`,
      env: { API_PORT: String(API_PORT) },
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: `pnpm exec vite dev --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      env: { API_URL: `http://localhost:${API_PORT}` },
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
