import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { IdGenerator } from '@plume/shared';
import { NODE } from '../schema.js';

export const pasteIdsKey = new PluginKey('pasteIds');

export interface ExistingIds {
  blocks: Set<string>;
  sentences: Set<string>;
}

export function existingIds(doc: PMNode): ExistingIds {
  const ids: ExistingIds = { blocks: new Set(), sentences: new Set() };
  doc.descendants((node) => {
    if (node.type.name === NODE.section || node.type.name === NODE.paragraph) {
      if (node.attrs.id) ids.blocks.add(node.attrs.id as string);
    }
    for (const mark of node.marks) {
      if (mark.type.name === 'sentence' && mark.attrs.id)
        ids.sentences.add(mark.attrs.id as string);
    }
    return true;
  });
  return ids;
}

/**
 * Régénère, dans un contenu collé, les IDs (blocs et phrases) qui existent déjà dans le
 * document : un copier-coller crée une copie, avec ses propres IDs. Un même ancien ID reçoit
 * le même nouvel ID dans tout le collage, pour qu'une phrase coupée par du gras reste une.
 */
export function dedupeSlice(slice: Slice, existing: ExistingIds, newId: IdGenerator): Slice {
  const remapped = new Map<string, string>();
  const fresh = (oldId: string, kind: 'section' | 'paragraph' | 'sentence') => {
    let id = remapped.get(oldId);
    if (!id) {
      id = newId(kind);
      remapped.set(oldId, id);
    }
    return id;
  };

  const mapNode = (node: PMNode): PMNode => {
    if (node.isText) {
      const marks = node.marks.map((mark) => {
        const id = mark.attrs.id as string | null;
        if (mark.type.name !== 'sentence' || !id || !existing.sentences.has(id)) return mark;
        return mark.type.create({ ...mark.attrs, id: fresh(id, 'sentence') });
      });
      return node.mark(marks);
    }
    let attrs = node.attrs;
    const id = node.attrs.id as string | null | undefined;
    if (
      id &&
      existing.blocks.has(id) &&
      (node.type.name === NODE.section || node.type.name === NODE.paragraph)
    ) {
      attrs = {
        ...attrs,
        id: fresh(id, node.type.name === NODE.section ? 'section' : 'paragraph'),
      };
    }
    return node.type.create(attrs, mapFragment(node.content), node.marks);
  };
  const mapFragment = (fragment: Fragment): Fragment => {
    const children: PMNode[] = [];
    fragment.forEach((child) => children.push(mapNode(child)));
    return Fragment.from(children);
  };

  return new Slice(mapFragment(slice.content), slice.openStart, slice.openEnd);
}

export function pasteIdsPlugin(newId: IdGenerator): Plugin {
  return new Plugin({
    key: pasteIdsKey,
    props: {
      transformPasted(slice, view) {
        // Glisser-déposer interne : la source est supprimée dans la même transaction,
        // les IDs doivent suivre le contenu déplacé.
        if (view.dragging?.move) return slice;
        return dedupeSlice(slice, existingIds(view.state.doc), newId);
      },
    },
  });
}
