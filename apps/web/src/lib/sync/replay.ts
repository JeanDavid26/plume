import { ApiError, type Api } from '../api/client.js';
import { chunkOps } from './diff.js';
import { pendingOps, type DraftStore } from './drafts.js';

/** Essais dont la sauvegarde est gérée par une page ouverte (le rejeu global les ignore). */
export const activeEssays = new Set<string>();

export const nowIso = (): string => new Date().toISOString();

/**
 * Rejoue les brouillons non synchronisés des essais qui ne sont pas ouverts (au démarrage
 * de l'application et au retour en ligne). Renvoie les IDs des essais synchronisés.
 */
export async function replayDrafts(
  store: DraftStore,
  api: Pick<Api, 'applyOps'>,
): Promise<string[]> {
  const synced: string[] = [];
  for (const draft of await store.list()) {
    if (activeEssays.has(draft.essayId)) continue;
    const ops = pendingOps(draft);
    if (ops.length === 0) continue;
    try {
      for (const chunk of chunkOps(ops)) await api.applyOps(draft.essayId, { ops: chunk });
      await store.put({
        ...draft,
        base: draft.pending,
        queuedOps: [],
        queuedBase: draft.pending,
        updatedAt: nowIso(),
      });
      synced.push(draft.essayId);
    } catch (error) {
      // Essai supprimé entre-temps : le brouillon n'a plus de sens
      if (error instanceof ApiError && error.status === 404) await store.delete(draft.essayId);
      // Hors ligne ou session expirée : le brouillon attend
      else if (error instanceof ApiError && (error.isNetworkError || error.isUnauthorized)) break;
    }
  }
  return synced;
}
