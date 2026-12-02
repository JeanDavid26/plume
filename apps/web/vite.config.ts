import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      compilerOptions: {
        // Runes partout, sauf dans les dépendances (peut disparaître avec Svelte 6).
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
      },
      // Usage local : un serveur Node simple (`node build`).
      adapter: adapter(),
    }),
  ],
  server: {
    // Le front appelle /api/* ; Vite relaie vers l'API Nest, donc pas de CORS.
    proxy: { '/api': API_URL },
  },
  // Même relais pour `vite preview` (build de production, utilisé par les tests e2e)
  preview: {
    proxy: { '/api': API_URL },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
