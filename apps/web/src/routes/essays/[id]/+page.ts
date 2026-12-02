import { error } from '@sveltejs/kit';
import { ApiError, createApi } from '#lib/api/client.js';
import { contentFromEssay } from '#lib/editor/convert.js';
import { describeError } from '#lib/essays/essay-list.svelte.js';
import { diffContent } from '#lib/sync/diff.js';
import { draftStore } from '#lib/sync/drafts.js';
import type { PageLoad } from './$types';

/**
 * Charge l'essai depuis l'API et le brouillon local (IndexedDB) :
 * - un brouillon avec des modifications non envoyées l'emporte (last write wins) ;
 * - si l'API est injoignable, le brouillon permet de continuer à écrire hors ligne.
 */
export const load: PageLoad = async ({ fetch, params }) => {
  const store = draftStore();
  const draft = await store.get(params.id).catch(() => undefined);

  try {
    const essay = await createApi(fetch).getEssay(params.id);
    const server = contentFromEssay(essay);
    if (draft && diffContent(draft.base, draft.pending).length > 0) {
      return { title: essay.title, base: draft.base, initial: draft.pending, offline: false };
    }
    await store
      .put({
        essayId: essay.id,
        title: essay.title,
        base: server,
        pending: server,
        extraOps: [],
        updatedAt: new Date().toISOString(),
      })
      .catch(() => undefined);
    return { title: essay.title, base: server, initial: server, offline: false };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
      await store.delete(params.id).catch(() => undefined);
      error(404, 'Essai introuvable');
    }
    if (draft)
      return { title: draft.title, base: draft.base, initial: draft.pending, offline: true };
    error(503, describeError(e));
  }
};
