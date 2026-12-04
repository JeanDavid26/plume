export interface TextSegment {
  /** Position de début (incluse) dans le texte du paragraphe. */
  from: number;
  /** Position de fin (exclue). */
  to: number;
  text: string;
}

const segmenters = new Map<string, Intl.Segmenter>();

function sentenceSegmenter(locale: string | undefined): Intl.Segmenter {
  const key = locale ?? '';
  let s = segmenters.get(key);
  if (!s) {
    s = new Intl.Segmenter(locale, { granularity: 'sentence' });
    segmenters.set(key, s);
  }
  return s;
}

// Fermants (guillemets, parenthèses) qu'Intl.Segmenter laisse en tête du segment suivant
// quand une espace les précède, comme en typographie française : « non. » Fin.
const LEADING_CLOSERS = /^[\s\u00a0\u202f]*[»”’)\]]+[\s\u00a0\u202f]*/u;
// Points de suspension (…) suivis d'une majuscule : Intl.Segmenter ne coupe pas.
const ELLIPSIS_BREAK = /…[\s\u00a0\u202f]+(?=[«“"([]?[\s\u00a0\u202f]*\p{Lu})/gu;

/** Bornes brutes [from, to) d'Intl.Segmenter, corrigées pour la typographie française. */
function rawBoundaries(text: string, locale: string | undefined): [number, number][] {
  const out: [number, number][] = [];
  for (const { segment, index } of sentenceSegmenter(locale).segment(text)) {
    let from = index;
    const end = index + segment.length;
    // Coupe après les points de suspension suivis d'une majuscule
    for (const m of segment.matchAll(ELLIPSIS_BREAK)) {
      const cut = index + m.index + m[0].length;
      out.push([from, cut]);
      from = cut;
    }
    // Rattache les fermants de tête au segment précédent
    const prev = out.at(-1);
    const closers = prev ? LEADING_CLOSERS.exec(text.slice(from, end)) : null;
    if (prev && closers && closers[0].trim().length > 0) {
      prev[1] = from + closers[0].length;
      from = prev[1];
    }
    if (from < end) out.push([from, end]);
  }
  return out;
}

/**
 * Découpe un paragraphe en phrases avec `Intl.Segmenter`.
 * Chaque segment garde ses espaces de fin, si bien que la concaténation des
 * segments redonne exactement le texte. Un segment fait uniquement d'espaces
 * est rattaché au segment précédent (ou au suivant s'il est en tête).
 */
export function segmentSentences(text: string, locale?: string): TextSegment[] {
  const out: TextSegment[] = [];
  let pendingLead = 0; // espaces de tête à rattacher au premier vrai segment
  for (const [index, end] of rawBoundaries(text, locale)) {
    const segment = text.slice(index, end);
    const blank = segment.trim().length === 0;
    const last = out.at(-1);
    if (blank && last) {
      last.to = end;
      last.text += segment;
    } else if (blank) {
      pendingLead += segment.length;
    } else {
      const from = index - pendingLead;
      out.push({ from, to: end, text: text.slice(from, end) });
      pendingLead = 0;
    }
  }
  // Texte composé uniquement d'espaces : un seul segment
  if (out.length === 0 && text.length > 0) out.push({ from: 0, to: text.length, text });
  return out;
}

/**
 * Coupe les segments aux positions données (bornes strictement intérieures à un segment ;
 * les autres sont ignorées). La concaténation redonne toujours le texte.
 */
export function splitSegments(
  segments: readonly TextSegment[],
  cuts: readonly number[],
): TextSegment[] {
  const sorted = [...new Set(cuts)].sort((a, b) => a - b);
  const out: TextSegment[] = [];
  for (const seg of segments) {
    let from = seg.from;
    for (const cut of sorted) {
      if (cut <= from || cut >= seg.to) continue;
      out.push({ from, to: cut, text: seg.text.slice(from - seg.from, cut - seg.from) });
      from = cut;
    }
    out.push({ from, to: seg.to, text: seg.text.slice(from - seg.from) });
  }
  return out;
}
