import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { NODE } from '../schema.js';

/** Bloc mis en évidence depuis un panneau (survol d'une carte de l'Outline, par exemple). */
export interface HighlightTarget {
  kind: 'section' | 'paragraph';
  id: string;
}

export const highlightKey = new PluginKey<HighlightTarget | null>('highlight');

function decorations(state: EditorState, target: HighlightTarget): DecorationSet {
  const decos: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    const matches =
      node.attrs.id === target.id &&
      (target.kind === 'section'
        ? node.type.name === NODE.section
        : node.type.name === NODE.paragraph);
    if (matches) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'is-highlighted' }));
    return node.type.name === NODE.section || node.isTextblock === false;
  });
  return DecorationSet.create(state.doc, decos);
}

export function highlightPlugin(): Plugin<HighlightTarget | null> {
  return new Plugin<HighlightTarget | null>({
    key: highlightKey,
    state: {
      init: () => null,
      apply: (tr, value) => {
        const meta = tr.getMeta(highlightKey) as HighlightTarget | null | undefined;
        return meta === undefined ? value : meta;
      },
    },
    props: {
      decorations(state) {
        const target = highlightKey.getState(state);
        return target ? decorations(state, target) : DecorationSet.empty;
      },
    },
  });
}
