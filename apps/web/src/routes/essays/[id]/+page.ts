import { error } from '@sveltejs/kit';
import type { EssayStage } from '@plume/shared';
import { ApiError, createApi } from '#lib/api/client.js';
import { contentFromEssay } from '#lib/editor/convert.js';
import { describeError } from '#lib/essays/essay-list.svelte.js';
import { draftStore, pendingOps, type DraftRecord } from '#lib/sync/drafts.js';
import { variantSetsFromEssay } from '#lib/variants/variants.svelte.js';
import type { PageLoad } from './$types';

/**
 * Données de la page à partir d'un brouillon local. L'étape vient de l'API : hors ligne,
 * elle est inconnue (null) et ne s'affiche pas.
 */
function fromDraft(draft: DraftRecord, title: string, offline: boolean, stage: EssayStage | null) {
  return {
    title,
    stage,
    base: draft.base,
    queuedOps: draft.queuedOps ?? [],
    queuedBase: draft.queuedBase ?? draft.base,
    initial: draft.pending,
    variants: draft.variants ?? {},
    offline,
  };
}

/**
 * Charge l'essai depuis l'API et le brouillon local (IndexedDB) :
 * - un brouillon avec des modifications non envoyées l'emporte (last write wins) ;
 * - si l'API est injoignable, le brouillon permet de continuer à écrire hors ligne.
 */
export const load: PageLoad = async ({ fetch, params, parent }) => {
  // Session d'abord : les brouillons sont rangés par compte
  await parent();
  const store = draftStore();
  const draft = await store.get(params.id).catch(() => undefined);

  try {
    const essay = await createApi(fetch).getEssay(params.id);
    if (draft && pendingOps(draft).length > 0) {
      return {
        ...fromDraft(draft, essay.title, false, essay.stage),
        variants: draft.variants ?? variantSetsFromEssay(essay),
      };
    }
    const server = contentFromEssay(essay);
    const fresh: DraftRecord = {
      essayId: essay.id,
      title: essay.title,
      base: server,
      queuedOps: [],
      queuedBase: server,
      pending: server,
      variants: variantSetsFromEssay(essay),
      updatedAt: new Date().toISOString(),
    };
    await store.put(fresh).catch(() => undefined);
    return fromDraft(fresh, essay.title, false, essay.stage);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
      await store.delete(params.id).catch(() => undefined);
      error(404, 'Essai introuvable');
    }
    if (draft) return fromDraft(draft, draft.title, true, null);
    error(503, describeError(e));
  }
};
