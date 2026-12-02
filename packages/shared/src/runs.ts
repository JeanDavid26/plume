import { MARKS, type Mark, type Run } from './schemas/essay.js';

const MARK_ORDER = new Map<Mark, number>(MARKS.map((m, i) => [m, i]));

function canonicalMarks(marks: readonly Mark[]): Mark[] {
  return [...new Set(marks)].sort((a, b) => MARK_ORDER.get(a)! - MARK_ORDER.get(b)!);
}

function sameMarks(a: readonly Mark[], b: readonly Mark[]): boolean {
  return a.length === b.length && a.every((m, i) => m === b[i]);
}

/** Retire les morceaux vides, trie les marques et fusionne les morceaux voisins identiques. */
export function normalizeRuns(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    if (run.text.length === 0) continue;
    const marks = canonicalMarks(run.marks);
    const last = out.at(-1);
    if (last && sameMarks(last.marks, marks)) {
      last.text += run.text;
    } else {
      out.push({ text: run.text, marks });
    }
  }
  return out;
}

export function runsToText(runs: readonly Run[]): string {
  return runs.map((r) => r.text).join('');
}

export function textToRuns(text: string): Run[] {
  return text ? [{ text, marks: [] }] : [];
}

export function runsEqual(a: readonly Run[], b: readonly Run[]): boolean {
  const na = normalizeRuns(a);
  const nb = normalizeRuns(b);
  return (
    na.length === nb.length &&
    na.every((r, i) => r.text === nb[i]!.text && sameMarks(r.marks, nb[i]!.marks))
  );
}

/** Découpe des morceaux sur l'intervalle de caractères [from, to). */
export function sliceRuns(runs: readonly Run[], from: number, to: number): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const run of runs) {
    const start = pos;
    const end = pos + run.text.length;
    pos = end;
    if (end <= from || start >= to) continue;
    out.push({
      text: run.text.slice(Math.max(from, start) - start, Math.min(to, end) - start),
      marks: [...run.marks],
    });
  }
  return normalizeRuns(out);
}

export function countWords(text: string): number {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
  let count = 0;
  for (const s of segmenter.segment(text)) if (s.isWordLike) count++;
  return count;
}
