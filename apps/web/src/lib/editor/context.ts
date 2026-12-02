import type { Node as PMNode } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';
import { EXCERPT_MAX, type NoteTarget } from '@plume/shared';
import { chunksOf, paragraphsOf, sentenceIdOf } from './doc-utils.js';
import { NODE } from './schema.js';

/** Où se trouve le curseur : section, paragraphe et phrase (null dans un titre). */
export interface CursorContext {
  sectionId: string | null;
  paragraphId: string | null;
  sentenceId: string | null;
}

export const EMPTY_CONTEXT: CursorContext = {
  sectionId: null,
  paragraphId: null,
  sentenceId: null,
};

export function cursorContext(state: EditorState): CursorContext {
  const { $from } = state.selection;
  if ($from.depth < 2) return EMPTY_CONTEXT;
  const sectionId = String($from.node(1).attrs.id);
  if ($from.parent.type.name !== NODE.paragraph)
    return { sectionId, paragraphId: null, sentenceId: null };
  // Curseur : le texte juste avant (là où irait la frappe), sinon juste après (début de
  // paragraphe). Sélection : le texte qui la commence.
  const around = state.selection.empty
    ? ($from.nodeBefore ?? $from.nodeAfter)
    : ($from.nodeAfter ?? $from.nodeBefore);
  return {
    sectionId,
    paragraphId: String($from.parent.attrs.id),
    sentenceId: around ? sentenceIdOf(around) : null,
  };
}

function truncate(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length <= EXCERPT_MAX ? t : `${t.slice(0, EXCERPT_MAX - 1)}…`;
}

/**
 * Texte actuel de la cible d'une note (pour l'extrait gardé avec la note), ou undefined si
 * la cible n'existe plus dans le document.
 */
export function targetText(
  doc: PMNode,
  essay: { id: string; title: string },
  target: Pick<NoteTarget, 'kind' | 'id'>,
): string | undefined {
  if (target.kind === 'essay') return target.id === essay.id ? truncate(essay.title) : undefined;
  if (target.kind === 'section') {
    let title: string | undefined;
    doc.forEach((section) => {
      if (section.attrs.id === target.id) title = section.firstChild?.textContent ?? '';
    });
    return title === undefined ? undefined : truncate(title);
  }
  for (const p of paragraphsOf(doc)) {
    if (target.kind === 'paragraph' && p.id === target.id) return truncate(p.node.textContent);
    if (target.kind === 'sentence') {
      const text = chunksOf(p.node)
        .filter((c) => c.sentenceId === target.id)
        .map((c) => c.text)
        .join('');
      if (text) return truncate(text);
    }
  }
  return undefined;
}
