import { createApi } from '#lib/api/client.js';
import { describeError } from '#lib/essays/essay-list.svelte.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
  try {
    return { mistakes: await createApi(fetch).listMistakes(), loadError: null };
  } catch (error) {
    return { mistakes: [], loadError: describeError(error) };
  }
};
