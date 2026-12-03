import { EditorState, TextSelection, type Plugin, type Transaction } from '@tiptap/pm/state';
import { history } from '@tiptap/pm/history';
import type { IdKind } from '@plume/shared';
import { contentToDoc, type EssayContent } from '../convert.js';
import { blockIdsPlugin } from '../plugins/block-ids.js';
import { segmentationTransaction, sentencesPlugin } from '../plugins/sentences.js';

/** Générateur d'IDs prévisible : st_gen0001, pg_gen0002… */
export function testIds() {
  const prefix: Record<IdKind, string> = {
    essay: 'es',
    section: 'sc',
    paragraph: 'pg',
    sentence: 'st',
    variant: 'vr',
    note: 'nt',
    mistake: 'er',
    hint: 'hn',
    user: 'us',
    token: 'tk',
  };
  let n = 0;
  return (kind: IdKind) => `${prefix[kind]}_gen${String(++n).padStart(5, '0')}`;
}

/** Contenu minimal : une section, des paragraphes de phrases en texte brut. */
export function content(
  ...sections: { id: string; title?: string; paragraphs: [string, [string, string][]][] }[]
): EssayContent {
  return {
    sections: sections.map((s) => ({
      id: s.id,
      title: s.title ?? '',
      paragraphs: s.paragraphs.map(([id, sentences]) => ({
        id,
        sentences: sentences.map(([sid, text]) => ({ id: sid, runs: [{ text, marks: [] }] })),
      })),
    })),
  };
}

/** État d'éditeur sans interface, avec les plugins d'IDs et l'historique. */
export function createTestState(c: EssayContent, extraPlugins: Plugin[] = []) {
  const newId = testIds();
  let state = EditorState.create({
    doc: contentToDoc(c, () => newId('paragraph')),
    plugins: [
      history(),
      blockIdsPlugin(newId),
      sentencesPlugin({ newId, locale: 'fr' }),
      ...extraPlugins,
    ],
  });
  const api = {
    get state() {
      return state;
    },
    newId,
    apply(tr: Transaction) {
      state = state.apply(tr);
      return api;
    },
    /** Exécute une commande ProseMirror sur l'état courant. */
    run(command: (s: EditorState, d: (tr: Transaction) => void) => boolean) {
      return command(state, (tr) => (state = state.apply(tr)));
    },
    segment() {
      const tr = segmentationTransaction(state, newId, 'fr');
      if (tr) state = state.apply(tr);
      return api;
    },
    /** Place le curseur juste après la première occurrence de `text` (ou avant, si `before`). */
    cursorAt(text: string, { before = false } = {}) {
      let found = -1;
      state.doc.descendants((node, pos) => {
        if (found >= 0 || !node.isText) return found < 0;
        const i = node.text!.indexOf(text);
        if (i >= 0) found = pos + i + (before ? 0 : text.length);
        return false;
      });
      if (found < 0) throw new Error(`Texte introuvable : ${text}`);
      state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, found)));
      return api;
    },
    type(text: string) {
      state = state.apply(state.tr.insertText(text));
      return api;
    },
  };
  return api;
}
