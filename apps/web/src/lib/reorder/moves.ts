import type { IdGenerator } from '@plume/shared';
import type { Command } from '@tiptap/pm/state';
import {
  stepTarget,
  type MoveTarget,
  type OutlineSection,
  type SentenceOutlineSection,
} from '../editor/outline.js';
import { moveSentence } from '../editor/sentence-move.js';
import { applyMove } from '../editor/structure.js';
import { dropTarget, type DropHint as OutlineDropHint } from '../outline/drop.js';

export type ReorderItem = { kind: 'section' | 'paragraph' | 'sentence'; id: string };

export type ReorderTarget =
  MoveTarget | { kind: 'sentence'; id: string; paragraphId: string; beforeId: string | null };

export type ReorderHint =
  | OutlineDropHint
  | { on: 'sentence'; id: string; position: 'before' | 'after' }
  | { on: 'paragraph'; id: string; position: 'inside' };

/** Le plan sous la forme attendue par les déplacements de l'Outline (IDs seulement). */
function asOutline(sections: SentenceOutlineSection[]): OutlineSection[] {
  return sections.map((s) => ({
    id: s.id,
    title: s.title,
    paragraphs: s.paragraphs.map((p) => ({
      id: p.id,
      summary: '',
      runs: [],
      empty: p.sentences.length === 0,
    })),
  }));
}

/**
 * Déplacement d'un cran (Alt+↑/↓). Une phrase en tête de paragraphe remonte à la fin du
 * paragraphe précédent ; en fin de paragraphe, elle descend au début du suivant.
 */
export function reorderStep(
  sections: SentenceOutlineSection[],
  item: ReorderItem,
  direction: 'up' | 'down',
): ReorderTarget | null {
  if (item.kind !== 'sentence')
    return stepTarget(asOutline(sections), { kind: item.kind, id: item.id }, direction);

  const paragraphs = sections.flatMap((s) => s.paragraphs);
  const pi = paragraphs.findIndex((p) => p.sentences.some((x) => x.id === item.id));
  if (pi < 0) return null;
  const paragraph = paragraphs[pi]!;
  const si = paragraph.sentences.findIndex((x) => x.id === item.id);
  const move = (paragraphId: string, beforeId: string | null): ReorderTarget => ({
    kind: 'sentence',
    id: item.id,
    paragraphId,
    beforeId,
  });

  if (direction === 'up') {
    if (si > 0) return move(paragraph.id, paragraph.sentences[si - 1]!.id);
    const previous = paragraphs[pi - 1];
    return previous ? move(previous.id, null) : null;
  }
  if (si < paragraph.sentences.length - 1) {
    return move(paragraph.id, paragraph.sentences[si + 2]?.id ?? null);
  }
  const next = paragraphs[pi + 1];
  return next ? move(next.id, next.sentences[0]?.id ?? null) : null;
}

/** Traduit un dépôt (élément glissé + indication) en déplacement, ou null s'il est sans effet. */
export function reorderDropTarget(
  sections: SentenceOutlineSection[],
  item: ReorderItem,
  hint: ReorderHint,
): ReorderTarget | null {
  if (item.kind === 'sentence') {
    if (hint.on === 'paragraph' && hint.position === 'inside') {
      return { kind: 'sentence', id: item.id, paragraphId: hint.id, beforeId: null };
    }
    if (hint.on !== 'sentence' || hint.id === item.id) return null;
    const paragraph = sections
      .flatMap((s) => s.paragraphs)
      .find((p) => p.sentences.some((x) => x.id === hint.id));
    if (!paragraph) return null;
    const ids = paragraph.sentences.map((x) => x.id).filter((x) => x !== item.id);
    const beforeId = hint.position === 'before' ? hint.id : (ids[ids.indexOf(hint.id) + 1] ?? null);
    return { kind: 'sentence', id: item.id, paragraphId: paragraph.id, beforeId };
  }
  if (hint.on === 'sentence' || (hint.on === 'paragraph' && hint.position === 'inside'))
    return null;
  return dropTarget(asOutline(sections), { kind: item.kind, id: item.id }, hint);
}

export function applyReorder(target: ReorderTarget, newId: IdGenerator): Command {
  return target.kind === 'sentence'
    ? moveSentence(target.id, target.paragraphId, target.beforeId)
    : applyMove(target, newId);
}
