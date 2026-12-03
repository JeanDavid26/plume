import { redirect } from '@sveltejs/kit';
import { loadSession, loginUrl } from '#lib/auth/session.svelte.js';
import type { LayoutLoad } from './$types';

// Application à page unique : pas de rendu serveur. Les appels à /api passent par le proxy
// Vite, et l'état local (IndexedDB) n'existe que dans le navigateur.
export const ssr = false;

/** Toutes les pages exigent une session, sauf la page de connexion. */
export const load: LayoutLoad = async ({ fetch, route, url }) => {
  if (route.id === '/login') return { user: null, offline: false };
  const result = await loadSession(fetch);
  if (result.status === 'signed-out') redirect(307, loginUrl(url.pathname + url.search));
  return { user: result.user, offline: result.offline };
};
