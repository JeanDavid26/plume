import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { normalizeRuns, type Run } from '@plume/shared';
import { chunksOf, paragraphsOf } from '../doc-utils.js';

/**
 * Mode Réécriture : met en retrait tout le texte sauf la phrase travaillée, et affiche à sa
 * place l'aperçu d'une variante (survol dans le panneau), dans le contexte du paragraphe.
 */
export interface RewriteState {
  active: boolean;
  sentenceId: string | null;
  /** Variante prévisualisée à la place de la phrase (null : le texte réel). */
  preview: Run[] | null;
}

export const rewriteKey = new PluginKey<RewriteState>('rewrite');

const INITIAL: RewriteState = { active: false, sentenceId: null, preview: null };

/** Intervalle [from, to) du texte d'une phrase dans le document, ou null. */
export function sentenceRange(
  state: EditorState,
  sentenceId: string,
): { from: number; to: number } | null {
  for (const p of paragraphsOf(state.doc)) {
    let pos = p.pos + 1;
    let from = -1;
    let to = -1;
    for (const chunk of chunksOf(p.node)) {
      const end = pos + chunk.text.length;
      if (chunk.sentenceId === sentenceId) {
        if (from < 0) from = pos;
        to = end;
      }
      pos = end;
    }
    if (from >= 0) return { from, to };
  }
  return null;
}

/** Morceaux de texte (avec mise en forme) d'une phrase, tels qu'ils sont dans l'éditeur. */
export function sentenceRuns(state: EditorState, sentenceId: string): Run[] {
  const range = sentenceRange(state, sentenceId);
  if (!range) return [];
  const runs: Run[] = [];
  state.doc.nodesBetween(range.from, range.to, (node, pos) => {
    if (!node.isText) return true;
    const start = Math.max(range.from, pos) - pos;
    const end = Math.min(range.to, pos + node.nodeSize) - pos;
    runs.push({
      text: node.text!.slice(start, end),
      marks: node.marks.map((m) => m.type.name).filter((n) => n !== 'sentence') as Run['marks'],
    });
    return false;
  });
  return normalizeRuns(runs);
}

/**
 * Remplace le texte d'une phrase (variante choisie), en gardant son ID. Hors historique
 * d'annulation : le choix d'une variante se défait en choisissant une autre variante, pas
 * avec Ctrl+Z (qui remettrait l'ancien texte sans changer la variante active).
 */
export function replaceSentence(
  state: EditorState,
  sentenceId: string,
  runs: Run[],
): Transaction | null {
  const range = sentenceRange(state, sentenceId);
  const normalized = normalizeRuns(runs);
  if (!range || normalized.length === 0) return null;
  const { schema } = state;
  const nodes = normalized.map((run) =>
    schema.text(run.text, [
      schema.marks.sentence!.create({ id: sentenceId }),
      ...run.marks.map((m) => schema.marks[m]!.create()),
    ]),
  );
  return state.tr.replaceWith(range.from, range.to, nodes).setMeta('addToHistory', false);
}

function previewWidget(runs: Run[]): HTMLElement {
  const span = document.createElement('span');
  span.className = 'variant-preview';
  for (const run of runs) {
    let node: Node = document.createTextNode(run.text);
    for (const mark of run.marks) {
      const wrapper = document.createElement(
        mark === 'bold' ? 'strong' : mark === 'italic' ? 'em' : 'u',
      );
      wrapper.appendChild(node);
      node = wrapper;
    }
    span.appendChild(node);
  }
  return span;
}

function decorations(state: EditorState, value: RewriteState): DecorationSet {
  if (!value.active || !value.sentenceId) return DecorationSet.empty;
  const range = sentenceRange(state, value.sentenceId);
  if (!range) return DecorationSet.empty;
  if (value.preview) {
    const preview = value.preview;
    return DecorationSet.create(state.doc, [
      Decoration.inline(range.from, range.to, { class: 'variant-preview-hidden' }),
      Decoration.widget(range.from, () => previewWidget(preview), { side: -1, key: 'preview' }),
    ]);
  }
  return DecorationSet.create(state.doc, [
    Decoration.inline(range.from, range.to, { class: 'is-current-sentence' }),
  ]);
}

export function rewritePlugin(): Plugin<RewriteState> {
  return new Plugin<RewriteState>({
    key: rewriteKey,
    state: {
      init: () => INITIAL,
      apply(tr, value) {
        const meta = tr.getMeta(rewriteKey) as Partial<RewriteState> | undefined;
        return meta ? { ...value, ...meta } : value;
      },
    },
    props: {
      decorations: (state) => decorations(state, rewriteKey.getState(state) ?? INITIAL),
      attributes: (state): Record<string, string> =>
        rewriteKey.getState(state)?.active ? { class: 'rewrite-focus' } : {},
    },
  });
}
