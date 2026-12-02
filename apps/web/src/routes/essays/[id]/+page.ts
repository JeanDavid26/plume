import { error } from '@sveltejs/kit';
import { ApiError, createApi } from '#lib/api/client.js';
import { describeError } from '#lib/essays/essay-list.svelte.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, params }) => {
  try {
    return { essay: await createApi(fetch).getEssay(params.id) };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
      error(404, 'Essai introuvable');
    }
    error(503, describeError(e));
  }
};
