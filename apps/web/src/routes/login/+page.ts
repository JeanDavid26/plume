import { redirect } from '@sveltejs/kit';
import { createApi, type ProvidersResponse } from '#lib/api/client.js';
import { loadSession, safeReturnTo } from '#lib/auth/session.svelte.js';
import { describeError } from '#lib/essays/essay-list.svelte.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
  // Déjà connecté : rien à faire ici
  const current = await loadSession(fetch).catch(() => null);
  if (current?.status === 'signed-in' && !current.offline) redirect(307, returnTo);

  let providers: ProvidersResponse = { providers: [], testLogin: false };
  let loadError: string | null = null;
  try {
    providers = await createApi(fetch).getProviders();
  } catch (error) {
    loadError = describeError(error);
  }
  return { ...providers, returnTo, error: url.searchParams.get('error'), loadError };
};
