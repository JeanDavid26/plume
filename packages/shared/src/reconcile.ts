import { segmentSentences, splitSegments, type TextSegment } from './segment.js';
import { textSimilarity } from './similarity.js';

/** Morceau de texte du paragraphe tel qu'il est dans l'éditeur, avec l'ID de phrase qu'il porte. */
export interface IdChunk {
  text: string;
  sentenceId: string | null;
}

export interface KnownSentence {
  id: string;
  text: string;
}

export interface ReconcileInput {
  /** Texte du paragraphe, découpé selon les IDs actuellement posés (marks). */
  chunks: readonly IdChunk[];
  /** Dernier texte connu de chaque phrase (issu de la segmentation précédente). */
  previousText?: ReadonlyMap<string, string>;
  /** IDs déjà utilisés ailleurs dans le document : ils ne peuvent pas être repris ici. */
  unavailable?: ReadonlySet<string>;
  /** Phrases supprimées récemment, candidates à une résurrection par similarité. */
  graveyard?: readonly KnownSentence[];
  newId: () => string;
  locale?: string;
  /** Similarité minimale pour ressusciter une phrase du cimetière (défaut 0,6). */
  similarityThreshold?: number;
}

export type SentenceOrigin = 'kept' | 'revived' | 'new';

export interface ReconciledSentence extends TextSegment {
  id: string;
  origin: SentenceOrigin;
}

export interface ReconcileResult {
  sentences: ReconciledSentence[];
  /** IDs présents avant mais non repris : à verser au cimetière. */
  released: KnownSentence[];
}

/** Fin de phrase : ponctuation finale (et fermants éventuels) suivie d'espaces. */
const SENTENCE_END = /[.!?…][»”’"')\]]*[\s\u00a0\u202f]+$/u;

/**
 * Frontières entre deux phrases déjà posées à garder telles quelles : la première se termine
 * par une ponctuation finale suivie d'une espace. Intl.Segmenter ne coupe pas devant une
 * minuscule (« dort. il court ») ; sans cela, une variante choisie, ou une phrase déplacée,
 * qui commence par une minuscule fusionnerait avec la phrase précédente.
 */
function keptBreaks(chunks: readonly IdChunk[]): number[] {
  const cuts: number[] = [];
  let pos = 0;
  let before = '';
  let previousId: string | null = null;
  for (const chunk of chunks) {
    if (
      previousId &&
      chunk.sentenceId &&
      chunk.sentenceId !== previousId &&
      SENTENCE_END.test(before) &&
      /^\S/u.test(chunk.text)
    ) {
      cuts.push(pos);
    }
    before = chunk.sentenceId === previousId ? before + chunk.text : chunk.text;
    previousId = chunk.sentenceId;
    pos += chunk.text.length;
  }
  return cuts;
}

const SIMILARITY_WEIGHT = 0.7;
const OVERLAP_WEIGHT = 0.3;

/**
 * Re-segmente un paragraphe et attribue un ID stable à chaque phrase.
 *
 * 1. Position : pour chaque nouveau segment, on mesure combien de caractères portent
 *    chaque ancien ID. Un couple (segment, ID) qui se chevauche est candidat, avec un score
 *    qui combine la similarité au dernier texte connu de la phrase et la part du segment
 *    couverte. Les couples sont attribués par score décroissant (à égalité, le segment le
 *    plus à gauche gagne), chaque ID au plus une fois.
 * 2. Similarité : un segment resté sans ID peut reprendre une phrase supprimée récemment
 *    (ou libérée à l'étape 1) si son texte est assez proche.
 * 3. Sinon, nouvel ID.
 */
export function reconcileSentenceIds(input: ReconcileInput): ReconcileResult {
  const {
    chunks,
    previousText = new Map<string, string>(),
    unavailable = new Set<string>(),
    graveyard = [],
    newId,
    locale,
    similarityThreshold = 0.6,
  } = input;

  const text = chunks.map((c) => c.text).join('');
  const segments = splitSegments(segmentSentences(text, locale), keptBreaks(chunks));

  // Intervalles portés par chaque ID, et texte courant de chaque ID (repli si inconnu)
  const spans: { id: string; from: number; to: number }[] = [];
  const currentText = new Map<string, string>();
  let pos = 0;
  for (const chunk of chunks) {
    if (chunk.sentenceId) {
      spans.push({ id: chunk.sentenceId, from: pos, to: pos + chunk.text.length });
      currentText.set(chunk.sentenceId, (currentText.get(chunk.sentenceId) ?? '') + chunk.text);
    }
    pos += chunk.text.length;
  }
  const knownText = (id: string) => previousText.get(id) ?? currentText.get(id) ?? '';

  // 1. Position + similarité
  const candidates: { seg: number; id: string; score: number }[] = [];
  segments.forEach((seg, segIndex) => {
    const overlap = new Map<string, number>();
    for (const span of spans) {
      const n = Math.min(seg.to, span.to) - Math.max(seg.from, span.from);
      if (n > 0) overlap.set(span.id, (overlap.get(span.id) ?? 0) + n);
    }
    for (const [id, n] of overlap) {
      if (unavailable.has(id)) continue;
      const score =
        SIMILARITY_WEIGHT * textSimilarity(seg.text, knownText(id)) +
        OVERLAP_WEIGHT * (n / Math.max(1, seg.to - seg.from));
      candidates.push({ seg: segIndex, id, score });
    }
  });

  const assigned = new Array<{ id: string; origin: SentenceOrigin } | undefined>(segments.length);
  const used = new Set<string>();
  const assign = (list: typeof candidates, origin: SentenceOrigin) => {
    list.sort((a, b) => b.score - a.score || a.seg - b.seg);
    for (const c of list) {
      if (assigned[c.seg] || used.has(c.id)) continue;
      assigned[c.seg] = { id: c.id, origin };
      used.add(c.id);
    }
  };
  assign(candidates, 'kept');

  // Phrases présentes avant ce passage mais non reprises
  const released = new Map<string, KnownSentence>();
  for (const span of spans) {
    if (!used.has(span.id) && !released.has(span.id)) {
      released.set(span.id, { id: span.id, text: knownText(span.id) });
    }
  }

  // 2. Résurrection par similarité
  const pool = new Map<string, string>();
  for (const g of [...graveyard, ...released.values()]) {
    if (!used.has(g.id) && !unavailable.has(g.id)) pool.set(g.id, g.text);
  }
  const revivals: typeof candidates = [];
  segments.forEach((seg, segIndex) => {
    if (assigned[segIndex]) return;
    for (const [id, oldText] of pool) {
      const score = textSimilarity(seg.text, oldText);
      if (score >= similarityThreshold) revivals.push({ seg: segIndex, id, score });
    }
  });
  assign(revivals, 'revived');
  for (const id of used) released.delete(id);

  // 3. Nouveaux IDs
  const sentences = segments.map((seg, i) => {
    const a = assigned[i] ?? { id: newId(), origin: 'new' as const };
    return { ...seg, id: a.id, origin: a.origin };
  });

  return { sentences, released: [...released.values()] };
}
