import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { IdGenerator } from '@plume/shared';
import { NODE } from '../schema.js';

export const blockIdsKey = new PluginKey('blockIds');

const KIND = { [NODE.section]: 'section', [NODE.paragraph]: 'paragraph' } as const;

/**
 * Garantit que chaque section et chaque paragraphe a un ID unique. Un bloc sans ID, ou dont
 * l'ID apparaît déjà plus haut dans le document (Entrée qui coupe un paragraphe copie ses
 * attributs), reçoit un nouvel ID : la première occurrence garde le sien.
 */
export function blockIdsPlugin(newId: IdGenerator): Plugin {
  return new Plugin({
    key: blockIdsKey,
    appendTransaction(transactions, _old, state) {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      const seen = new Set<string>();
      const tr = state.tr;
      state.doc.descendants((node, pos) => {
        const kind = KIND[node.type.name as keyof typeof KIND];
        if (!kind) return node.type.name === NODE.section;
        const id = node.attrs.id as string | null;
        if (!id || seen.has(id)) {
          const fresh = newId(kind);
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: fresh });
          seen.add(fresh);
        } else {
          seen.add(id);
        }
        return kind === 'section';
      });
      return tr.docChanged ? tr.setMeta('addToHistory', false) : null;
    },
  });
}
