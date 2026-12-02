import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { HintLevel } from '@plume/shared';
import { chunksOf, paragraphsOf } from '../doc-utils.js';

/** Indice ouvert, tel que l'éditeur le souligne. */
export interface HintMark {
  id: string;
  sentenceId: string;
  quote: string;
  level: HintLevel;
}

export interface HintsState {
  hints: HintMark[];
  /** Indice survolé dans le panneau : souligné plus fort. */
  activeId: string | null;
}

export const hintsKey = new PluginKey<HintsState>('hints');

/** Texte et position de départ de chaque phrase du document. */
function sentenceSpans(state: EditorState): Map<string, { from: number; text: string }> {
  const spans = new Map<string, { from: number; text: string }>();
  for (const p of paragraphsOf(state.doc)) {
    let pos = p.pos + 1;
    for (const chunk of chunksOf(p.node)) {
      if (chunk.sentenceId) {
        const span = spans.get(chunk.sentenceId);
        if (span) span.text += chunk.text;
        else spans.set(chunk.sentenceId, { from: pos, text: chunk.text });
      }
      pos += chunk.text.length;
    }
  }
  return spans;
}

/**
 * Niveau 1 : la phrase est soulignée en pointillé (« il y a quelque chose ici »).
 * Niveau 2 et plus : le passage exact est souligné, s'il est encore dans la phrase.
 */
export function hintDecorations(state: EditorState, value: HintsState): DecorationSet {
  if (!value.hints.length) return DecorationSet.empty;
  const spans = sentenceSpans(state);
  const decos: Decoration[] = [];
  for (const hint of value.hints) {
    const span = spans.get(hint.sentenceId);
    if (!span) continue;
    const active = hint.id === value.activeId ? ' is-active' : '';
    const offset = hint.level >= 2 ? span.text.indexOf(hint.quote) : -1;
    if (offset >= 0) {
      const from = span.from + offset;
      decos.push(
        Decoration.inline(from, from + hint.quote.length, {
          class: `hint-quote${active}`,
          'data-hint-id': hint.id,
        }),
      );
    } else {
      const to = span.from + span.text.trimEnd().length;
      decos.push(
        Decoration.inline(span.from, to, {
          class: `hint-sentence${active}`,
          'data-hint-id': hint.id,
        }),
      );
    }
  }
  return DecorationSet.create(state.doc, decos);
}

export function hintsPlugin(): Plugin<HintsState> {
  return new Plugin<HintsState>({
    key: hintsKey,
    state: {
      init: () => ({ hints: [], activeId: null }),
      apply: (tr, value) => {
        const meta = tr.getMeta(hintsKey) as Partial<HintsState> | undefined;
        return meta ? { ...value, ...meta } : value;
      },
    },
    props: {
      decorations(state) {
        const value = hintsKey.getState(state);
        return value ? hintDecorations(state, value) : DecorationSet.empty;
      },
    },
  });
}
