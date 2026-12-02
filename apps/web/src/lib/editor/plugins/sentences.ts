import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import {
  reconcileSentenceIds,
  type IdChunk,
  type IdGenerator,
  type KnownSentence,
  type ReconciledSentence,
} from '@plume/shared';
import { chunksOf, paragraphsOf, sentenceIdsOf, sentenceTexts } from '../doc-utils.js';

export interface SentencesState {
  /** Paragraphes modifiés depuis la dernière segmentation. */
  dirty: ReadonlySet<string>;
  /** Dernier texte connu de chaque phrase (sert au matching par similarité). */
  previousText: ReadonlyMap<string, string>;
  /** Phrases supprimées récemment, qu'un collage proche peut ressusciter. */
  graveyard: readonly KnownSentence[];
}

interface SegmentationMeta {
  processed: string[];
  texts: Map<string, string>;
  released: KnownSentence[];
}

export const sentencesKey = new PluginKey<SentencesState>('sentences');

const GRAVEYARD_MAX = 200;
export const SEGMENTATION_DELAY_MS = 300;

function paragraphMap(doc: PMNode): Map<string, PMNode> {
  return new Map(paragraphsOf(doc).map((p) => [p.id, p.node]));
}

function withGraveyard(
  graveyard: readonly KnownSentence[],
  added: readonly KnownSentence[],
  removedIds: ReadonlySet<string>,
): KnownSentence[] {
  const byId = new Map<string, KnownSentence>();
  for (const g of [...graveyard, ...added]) if (!removedIds.has(g.id)) byId.set(g.id, g);
  return [...byId.values()].slice(-GRAVEYARD_MAX);
}

/** Les marks actuels correspondent-ils déjà exactement aux phrases calculées ? */
function sameSegmentation(chunks: readonly IdChunk[], sentences: readonly ReconciledSentence[]) {
  if (chunks.length !== sentences.length) return false;
  return chunks.every((c, i) => c.sentenceId === sentences[i]!.id && c.text === sentences[i]!.text);
}

/**
 * Transaction qui re-segmente les paragraphes modifiés et pose les marks `sentence`
 * (hors historique d'annulation), ou null s'il n'y a rien à faire.
 *
 * Un paragraphe non modifié garde ses IDs : ils sont indisponibles pour les autres. Les
 * paragraphes modifiés sont traités dans l'ordre du document et se réservent leurs IDs au
 * fur et à mesure, si bien qu'un ID ne peut jamais apparaître deux fois.
 */
export function segmentationTransaction(
  state: EditorState,
  newId: IdGenerator,
  locale?: string,
): Transaction | null {
  const plugin = sentencesKey.getState(state);
  if (!plugin || plugin.dirty.size === 0) return null;

  const paragraphs = paragraphsOf(state.doc);
  const taken = new Set<string>();
  for (const p of paragraphs) {
    if (!plugin.dirty.has(p.id)) for (const id of sentenceIdsOf(p.node)) taken.add(id);
  }

  const tr = state.tr;
  const sentenceType = state.schema.marks.sentence!;
  const meta: SegmentationMeta = { processed: [...plugin.dirty], texts: new Map(), released: [] };

  for (const p of paragraphs) {
    if (!plugin.dirty.has(p.id)) continue;
    const chunks = chunksOf(p.node);
    const result = reconcileSentenceIds({
      chunks,
      previousText: plugin.previousText,
      unavailable: taken,
      graveyard: plugin.graveyard,
      newId: () => newId('sentence'),
      locale,
    });
    for (const s of result.sentences) {
      taken.add(s.id);
      meta.texts.set(s.id, s.text);
    }
    meta.released.push(...result.released);

    if (!sameSegmentation(chunks, result.sentences)) {
      // Les steps de marks ne déplacent pas les positions : pas de remapping nécessaire
      const start = p.pos + 1;
      tr.removeMark(start, start + p.node.content.size, sentenceType);
      for (const s of result.sentences) {
        tr.addMark(start + s.from, start + s.to, sentenceType.create({ id: s.id }));
      }
    }
  }

  return tr.setMeta(sentencesKey, meta).setMeta('addToHistory', false);
}

/**
 * Plugin de segmentation : suit les paragraphes modifiés et, après une pause de frappe,
 * re-segmente ces paragraphes avec `Intl.Segmenter` en gardant les IDs existants.
 */
export function sentencesPlugin(options: {
  newId: IdGenerator;
  locale?: string;
  delayMs?: number;
}): Plugin<SentencesState> {
  const delay = options.delayMs ?? SEGMENTATION_DELAY_MS;

  return new Plugin<SentencesState>({
    key: sentencesKey,
    state: {
      init: (_config, state) => ({
        // Le document initial peut contenir du texte sans phrase (collage, import) :
        // on le marque à segmenter dès le départ.
        dirty: new Set(
          paragraphsOf(state.doc)
            .filter((p) => chunksOf(p.node).some((c) => !c.sentenceId))
            .map((p) => p.id),
        ),
        previousText: sentenceTexts(state.doc),
        graveyard: [],
      }),
      apply(tr, value, oldState, newState) {
        const meta = tr.getMeta(sentencesKey) as SegmentationMeta | undefined;
        if (meta) {
          const dirty = new Set(value.dirty);
          for (const id of meta.processed) dirty.delete(id);
          const previousText = new Map(value.previousText);
          for (const r of meta.released) previousText.delete(r.id);
          for (const [id, text] of meta.texts) previousText.set(id, text);
          const assigned = new Set(meta.texts.keys());
          return {
            dirty,
            previousText,
            graveyard: withGraveyard(value.graveyard, meta.released, assigned),
          };
        }
        if (!tr.docChanged) return value;

        // Paragraphes nouveaux ou modifiés (les nœuds inchangés gardent leur identité)
        const before = paragraphMap(oldState.doc);
        const after = paragraphMap(newState.doc);
        const dirty = new Set(value.dirty);
        for (const [id, node] of after) if (before.get(id) !== node) dirty.add(id);

        // Paragraphes supprimés : leurs phrases rejoignent le cimetière
        const buried: KnownSentence[] = [];
        for (const [id, node] of before) {
          if (after.has(id)) continue;
          dirty.delete(id);
          for (const sid of sentenceIdsOf(node)) {
            buried.push({ id: sid, text: value.previousText.get(sid) ?? '' });
          }
        }
        return {
          ...value,
          dirty,
          graveyard: buried.length
            ? withGraveyard(value.graveyard, buried, new Set())
            : value.graveyard,
        };
      },
    },
    view(view) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const run = () => {
        timer = undefined;
        // Pas de modification du document pendant une composition (IME, accents morts)
        if (view.composing) {
          timer = setTimeout(run, delay);
          return;
        }
        flushSegmentation(view, options.newId, options.locale);
      };
      return {
        update(view, prevState) {
          if (view.state.doc === prevState.doc) return;
          if (!sentencesKey.getState(view.state)?.dirty.size) return;
          clearTimeout(timer);
          timer = setTimeout(run, delay);
        },
        destroy() {
          clearTimeout(timer);
        },
      };
    },
  });
}

/** Segmente immédiatement les paragraphes en attente (avant une sauvegarde, par exemple). */
export function flushSegmentation(view: EditorView, newId: IdGenerator, locale?: string): void {
  const tr = segmentationTransaction(view.state, newId, locale);
  if (tr) view.dispatch(tr);
}
