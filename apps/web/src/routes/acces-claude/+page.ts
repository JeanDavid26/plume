import { createApi } from '#lib/api/client.js';
import { describeError } from '#lib/essays/essay-list.svelte.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
  try {
    return { tokens: await createApi(fetch).listTokens(), loadError: null };
  } catch (error) {
    return { tokens: [], loadError: describeError(error) };
  }
};
