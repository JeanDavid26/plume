import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { chunksOf, paragraphsOf } from '../doc-utils.js';

export const sentenceOutlineKey = new PluginKey<boolean>('sentenceOutline');

function decorations(state: EditorState): DecorationSet {
  const decos: Decoration[] = [];
  for (const p of paragraphsOf(state.doc)) {
    let pos = p.pos + 1;
    let index = 0;
    for (const chunk of chunksOf(p.node)) {
      const end = pos + chunk.text.length;
      decos.push(
        Decoration.inline(pos, end, {
          class: chunk.sentenceId ? `sentence-${index++ % 2 ? 'b' : 'a'}` : 'sentence-pending',
          title: chunk.sentenceId ?? 'pas encore segmenté',
        }),
      );
      pos = end;
    }
  }
  return DecorationSet.create(state.doc, decos);
}

/** Affiche (sur demande) les phrases détectées en alternant deux couleurs de fond. */
export function sentenceOutlinePlugin(): Plugin<boolean> {
  return new Plugin<boolean>({
    key: sentenceOutlineKey,
    state: {
      init: () => false,
      apply: (tr, value) => (tr.getMeta(sentenceOutlineKey) as boolean | undefined) ?? value,
    },
    props: {
      decorations: (state) =>
        sentenceOutlineKey.getState(state) ? decorations(state) : DecorationSet.empty,
    },
  });
}
