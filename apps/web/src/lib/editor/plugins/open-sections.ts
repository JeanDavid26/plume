import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { sectionColors, sectionColorVar } from '../../outline/section-colors.js';
import { NODE } from '../schema.js';

/**
 * Sections dépliées dans le plan : l'éditeur les marque d'un filet vertical, pour voir
 * quelle partie du texte le plan détaille.
 */
export const openSectionsKey = new PluginKey<ReadonlySet<string>>('openSections');

function decorations(state: EditorState, open: ReadonlySet<string>): DecorationSet {
  if (open.size === 0) return DecorationSet.empty;
  const ids: string[] = [];
  state.doc.forEach((node) => {
    if (node.type.name === NODE.section) ids.push(String(node.attrs.id));
  });
  const colors = sectionColors(ids);
  const decos: Decoration[] = [];
  state.doc.forEach((node, pos) => {
    const id = String(node.attrs.id);
    if (node.type.name === NODE.section && open.has(id)) {
      // Même couleur que la carte de la section dans le plan
      decos.push(
        Decoration.node(pos, pos + node.nodeSize, {
          class: 'is-outline-open',
          style: `--section-color: ${sectionColorVar(colors.get(id) ?? 0)}`,
        }),
      );
    }
  });
  return DecorationSet.create(state.doc, decos);
}

export function openSectionsPlugin(): Plugin<ReadonlySet<string>> {
  return new Plugin<ReadonlySet<string>>({
    key: openSectionsKey,
    state: {
      init: () => new Set(),
      apply: (tr, value) =>
        (tr.getMeta(openSectionsKey) as ReadonlySet<string> | undefined) ?? value,
    },
    props: {
      decorations: (state) => decorations(state, openSectionsKey.getState(state) ?? new Set()),
    },
  });
}
