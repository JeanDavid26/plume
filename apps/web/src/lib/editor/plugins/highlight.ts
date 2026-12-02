import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { chunksOf, paragraphsOf } from '../doc-utils.js';
import { NODE } from '../schema.js';

/** Élément mis en évidence depuis un panneau (carte de l'Outline, note…). */
export interface HighlightTarget {
  kind: 'section' | 'paragraph' | 'sentence';
  id: string;
}

export const highlightKey = new PluginKey<HighlightTarget | null>('highlight');

function decorations(state: EditorState, target: HighlightTarget): DecorationSet {
  const decos: Decoration[] = [];
  if (target.kind === 'sentence') {
    for (const p of paragraphsOf(state.doc)) {
      let pos = p.pos + 1;
      for (const chunk of chunksOf(p.node)) {
        const end = pos + chunk.text.length;
        if (chunk.sentenceId === target.id) {
          decos.push(Decoration.inline(pos, end, { class: 'is-highlighted-inline' }));
        }
        pos = end;
      }
    }
    return DecorationSet.create(state.doc, decos);
  }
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
