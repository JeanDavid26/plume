import type { Node as PMNode } from '@tiptap/pm/model';
import { normalizeRuns, type EssayIds, type IdChunk, type Run } from '@plume/shared';
import { NODE } from './schema.js';

export interface PositionedNode {
  node: PMNode;
  /** Position juste avant le nœud. */
  pos: number;
  id: string;
}

/** Paragraphes du document, dans l'ordre. */
export function paragraphsOf(doc: PMNode): PositionedNode[] {
  const out: PositionedNode[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === NODE.paragraph) {
      out.push({ node, pos, id: String(node.attrs.id) });
      return false;
    }
    return node.type.name !== NODE.sectionTitle;
  });
  return out;
}

export function sentenceIdOf(textNode: PMNode): string | null {
  const mark = textNode.marks.find((m) => m.type.name === 'sentence');
  return mark ? (mark.attrs.id as string) : null;
}

/** Texte du paragraphe découpé selon les marks `sentence` (morceaux voisins fusionnés). */
export function chunksOf(paragraph: PMNode): IdChunk[] {
  const chunks: IdChunk[] = [];
  paragraph.forEach((child) => {
    const sentenceId = sentenceIdOf(child);
    const last = chunks.at(-1);
    if (last && last.sentenceId === sentenceId) last.text += child.text ?? '';
    else chunks.push({ text: child.text ?? '', sentenceId });
  });
  return chunks;
}

/** Texte de chaque phrase du document (ID → texte). */
export function sentenceTexts(doc: PMNode): Map<string, string> {
  const texts = new Map<string, string>();
  for (const { node } of paragraphsOf(doc)) {
    for (const chunk of chunksOf(node)) {
      if (chunk.sentenceId) {
        texts.set(chunk.sentenceId, (texts.get(chunk.sentenceId) ?? '') + chunk.text);
      }
    }
  }
  return texts;
}

/** IDs de phrases présents dans un paragraphe. */
export function sentenceIdsOf(paragraph: PMNode): Set<string> {
  const ids = new Set<string>();
  paragraph.forEach((child) => {
    const id = sentenceIdOf(child);
    if (id) ids.add(id);
  });
  return ids;
}

/** IDs ciblables présents dans le document (statut orphelin des notes, côté client). */
export function docIds(doc: PMNode): EssayIds {
  const ids: EssayIds = { sections: new Set(), paragraphs: new Set(), sentences: new Set() };
  doc.forEach((section) => ids.sections.add(String(section.attrs.id)));
  for (const p of paragraphsOf(doc)) {
    ids.paragraphs.add(p.id);
    for (const id of sentenceIdsOf(p.node)) ids.sentences.add(id);
  }
  return ids;
}

/** Texte formaté d'un paragraphe (toutes ses phrases, sans les marks de phrase). */
export function paragraphRuns(paragraph: PMNode): Run[] {
  const runs: Run[] = [];
  paragraph.forEach((child) => {
    runs.push({
      text: child.text ?? '',
      marks: child.marks.map((m) => m.type.name).filter((n) => n !== 'sentence') as Run['marks'],
    });
  });
  return normalizeRuns(runs);
}
