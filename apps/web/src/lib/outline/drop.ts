import type { MoveTarget, OutlineSection } from '../editor/outline.js';

export type DragItem = { kind: 'section' | 'paragraph'; id: string };

/** Où l'élément glissé serait déposé, par rapport à une carte. */
export type DropHint =
  | { on: 'section'; id: string; position: 'before' | 'after' | 'inside' }
  | { on: 'paragraph'; id: string; position: 'before' | 'after' };

/** Élément qui suit `id` dans `ids`, en ignorant l'élément déplacé. */
function nextAfter(ids: string[], id: string, moving: string): string | null {
  const list = ids.filter((x) => x !== moving);
  return list[list.indexOf(id) + 1] ?? null;
}

/** Traduit un dépôt (élément glissé + indication) en déplacement, ou null s'il est sans effet. */
export function dropTarget(
  outline: OutlineSection[],
  item: DragItem,
  hint: DropHint,
): MoveTarget | null {
  if (item.kind === 'section') {
    if (hint.on !== 'section' || hint.position === 'inside' || hint.id === item.id) return null;
    const ids = outline.map((s) => s.id);
    const beforeId = hint.position === 'before' ? hint.id : nextAfter(ids, hint.id, item.id);
    return { kind: 'section', id: item.id, beforeId };
  }

  if (hint.on === 'section') {
    const section = outline.find((s) => s.id === hint.id);
    if (!section) return null;
    const ids = section.paragraphs.map((p) => p.id).filter((p) => p !== item.id);
    return {
      kind: 'paragraph',
      id: item.id,
      sectionId: section.id,
      beforeId: hint.position === 'after' ? null : (ids[0] ?? null),
    };
  }

  if (hint.id === item.id) return null;
  const section = outline.find((s) => s.paragraphs.some((p) => p.id === hint.id));
  if (!section) return null;
  const ids = section.paragraphs.map((p) => p.id);
  const beforeId = hint.position === 'before' ? hint.id : nextAfter(ids, hint.id, item.id);
  return { kind: 'paragraph', id: item.id, sectionId: section.id, beforeId };
}

/** Avant ou après une carte selon la position verticale du pointeur. */
export function halfOf(event: DragEvent, element: HTMLElement): 'before' | 'after' {
  const rect = element.getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}
