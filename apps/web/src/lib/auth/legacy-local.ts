import type { DraftStore } from '../sync/drafts.js';
import type { NoteOutbox } from '../notes/outbox.js';

/**
 * Brouillons et notes en attente d'avant l'authentification : repris par le premier compte
 * qui se connecte sur ce navigateur (comme ses essais côté serveur), puis effacés de
 * l'ancienne base. Un brouillon déjà présent chez le compte n'est pas écrasé.
 */
export async function adoptLegacyLocalData(
  from: { drafts: DraftStore; notes: NoteOutbox },
  to: { drafts: DraftStore; notes: NoteOutbox },
): Promise<number> {
  let moved = 0;
  for (const draft of await from.drafts.list()) {
    if (!(await to.drafts.get(draft.essayId))) {
      await to.drafts.put(draft);
      moved++;
    }
    await from.drafts.delete(draft.essayId);
  }
  for (const change of await from.notes.list()) {
    if (!(await to.notes.get(change.noteId))) {
      await to.notes.put(change);
      moved++;
    }
    await from.notes.delete(change.noteId);
  }
  return moved;
}
