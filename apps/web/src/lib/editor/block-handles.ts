import { TextSelection, type Command } from '@tiptap/pm/state';
import type { IdGenerator } from '@plume/shared';
import type { MoveTarget } from './outline.js';
import { NODE } from './schema.js';

/** Bloc sous les poignées : un titre de section (porte la section) ou un paragraphe. */
export type HandleBlock = { kind: 'section'; id: string } | { kind: 'paragraph'; id: string };

/**
 * Insère un paragraphe vide dans une section : après `afterId`, ou en tête de section si
 * null (« + » d'un titre). Le curseur s'y place.
 */
export function insertParagraph(
  sectionId: string,
  afterId: string | null,
  newId: IdGenerator,
): Command {
  return (state, dispatch) => {
    let at = -1;
    state.doc.forEach((section, sectionPos) => {
      if (section.attrs.id !== sectionId) return;
      section.forEach((child, offset) => {
        const pos = sectionPos + 1 + offset;
        if (afterId === null && child.type.name === NODE.sectionTitle) at = pos + child.nodeSize;
        if (child.type.name === NODE.paragraph && child.attrs.id === afterId) {
          at = pos + child.nodeSize;
        }
      });
    });
    if (at < 0) return false;
    if (dispatch) {
      const paragraph = state.schema.nodes.paragraph!.create({ id: newId('paragraph') });
      const tr = state.tr.insert(at, paragraph);
      tr.setSelection(TextSelection.create(tr.doc, at + 1));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/** Endroit où déposer un bloc glissé, avec sa hauteur à l'écran (pour l'indicateur). */
export type DropSlot =
  | { kind: 'section'; beforeId: string | null; y: number }
  | { kind: 'paragraph'; sectionId: string; beforeId: string | null; y: number };

/** L'emplacement le plus proche de la position verticale du pointeur. */
export function nearestSlot<S extends { y: number }>(slots: readonly S[], y: number): S | null {
  let best: S | null = null;
  for (const slot of slots) {
    if (!best || Math.abs(slot.y - y) < Math.abs(best.y - y)) best = slot;
  }
  return best;
}

/**
 * Déplacement correspondant à un dépôt, ou null s'il ne change rien (bloc déposé juste
 * avant ou juste après lui-même). `order` : IDs des sections, ou des paragraphes de la
 * section d'arrivée, dans l'ordre du texte.
 */
export function slotTarget(
  block: HandleBlock,
  slot: DropSlot,
  order: { sections: string[]; paragraphsOf: (sectionId: string) => string[] },
): MoveTarget | null {
  if (block.kind === 'section' && slot.kind === 'section') {
    const ids = order.sections;
    const next = ids[ids.indexOf(block.id) + 1] ?? null;
    if (slot.beforeId === block.id || slot.beforeId === next) return null;
    return { kind: 'section', id: block.id, beforeId: slot.beforeId };
  }
  if (block.kind === 'paragraph' && slot.kind === 'paragraph') {
    const ids = order.paragraphsOf(slot.sectionId);
    const index = ids.indexOf(block.id);
    if (index >= 0 && (slot.beforeId === block.id || slot.beforeId === (ids[index + 1] ?? null))) {
      return null;
    }
    return {
      kind: 'paragraph',
      id: block.id,
      sectionId: slot.sectionId,
      beforeId: slot.beforeId,
    };
  }
  return null;
}
