import { MAX_OPS_PER_BATCH, runsEqual, type EssayOp } from '@plume/shared';
import type { ContentParagraph, EssayContent } from '../editor/convert.js';

function sameSkeleton(a: EssayContent, b: EssayContent): boolean {
  return (
    a.sections.length === b.sections.length &&
    a.sections.every((sa, i) => {
      const sb = b.sections[i]!;
      return (
        sa.id === sb.id &&
        sa.title === sb.title &&
        sa.paragraphs.length === sb.paragraphs.length &&
        sa.paragraphs.every((p, j) => p.id === sb.paragraphs[j]!.id)
      );
    })
  );
}

function sameParagraph(a: ContentParagraph, b: ContentParagraph): boolean {
  return (
    a.sentences.length === b.sentences.length &&
    a.sentences.every((s, i) => {
      const t = b.sentences[i]!;
      return s.id === t.id && runsEqual(s.runs, t.runs);
    })
  );
}

/**
 * Opérations qui transforment `base` (dernier état confirmé par le serveur) en `next`
 * (état local) : le squelette s'il a changé, puis chaque paragraphe nouveau ou modifié.
 * Le squelette vient en premier pour que les nouveaux paragraphes existent déjà.
 */
export function diffContent(base: EssayContent, next: EssayContent): EssayOp[] {
  const ops: EssayOp[] = [];
  if (!sameSkeleton(base, next)) {
    ops.push({
      type: 'setStructure',
      sections: next.sections.map((s) => ({
        id: s.id,
        title: s.title,
        paragraphIds: s.paragraphs.map((p) => p.id),
      })),
    });
  }

  const before = new Map<string, ContentParagraph>();
  for (const s of base.sections) for (const p of s.paragraphs) before.set(p.id, p);

  for (const s of next.sections) {
    for (const p of s.paragraphs) {
      const old = before.get(p.id);
      // Un nouveau paragraphe vide n'a pas besoin de setParagraph : setStructure le crée vide
      if (old ? sameParagraph(old, p) : p.sentences.length === 0) continue;
      ops.push({ type: 'setParagraph', paragraphId: p.id, sentences: p.sentences });
    }
  }
  return ops;
}

/** Découpe une liste d'opérations en lots acceptés par l'API. */
export function chunkOps(ops: readonly EssayOp[], size = MAX_OPS_PER_BATCH): EssayOp[][] {
  const chunks: EssayOp[][] = [];
  for (let i = 0; i < ops.length; i += size) chunks.push(ops.slice(i, i + size));
  return chunks;
}
