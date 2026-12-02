import type { Node as PMNode } from '@tiptap/pm/model';
import { NODE } from './schema.js';

export interface OutlineParagraph {
  id: string;
  /** Première phrase du paragraphe (ou tout son texte s'il n'y en a qu'une). */
  summary: string;
  empty: boolean;
}

export interface OutlineSection {
  id: string;
  title: string;
  paragraphs: OutlineParagraph[];
}

/** Première phrase d'un paragraphe, d'après ses marks `sentence`. */
function firstSentence(paragraph: PMNode): string {
  let id: string | null | undefined;
  let text = '';
  paragraph.forEach((child) => {
    const sid = child.marks.find((m) => m.type.name === 'sentence')?.attrs.id as string | undefined;
    if (id === undefined) id = sid ?? null;
    if ((sid ?? null) === id) text += child.text ?? '';
  });
  return text.trim() || paragraph.textContent.trim();
}

/** Plan de l'essai : sections et résumé de chaque paragraphe. */
export function outlineOf(doc: PMNode): OutlineSection[] {
  const sections: OutlineSection[] = [];
  doc.forEach((section) => {
    const out: OutlineSection = { id: String(section.attrs.id), title: '', paragraphs: [] };
    section.forEach((child) => {
      if (child.type.name === NODE.sectionTitle) {
        out.title = child.textContent;
      } else {
        out.paragraphs.push({
          id: String(child.attrs.id),
          summary: firstSentence(child),
          empty: child.content.size === 0,
        });
      }
    });
    sections.push(out);
  });
  return sections;
}

export type MoveTarget =
  | { kind: 'section'; id: string; beforeId: string | null }
  | { kind: 'paragraph'; id: string; sectionId: string; beforeId: string | null };

/**
 * Déplacement d'un cran vers le haut ou le bas (raccourcis clavier), ou null si impossible.
 * Un paragraphe en tête de section remonte à la fin de la section précédente ; en fin de
 * section, il descend au début de la suivante.
 */
export function stepTarget(
  outline: OutlineSection[],
  item: { kind: 'section' | 'paragraph'; id: string },
  direction: 'up' | 'down',
): MoveTarget | null {
  if (item.kind === 'section') {
    const i = outline.findIndex((s) => s.id === item.id);
    if (i < 0) return null;
    if (direction === 'up') {
      return i === 0 ? null : { kind: 'section', id: item.id, beforeId: outline[i - 1]!.id };
    }
    if (i === outline.length - 1) return null;
    return { kind: 'section', id: item.id, beforeId: outline[i + 2]?.id ?? null };
  }

  const si = outline.findIndex((s) => s.paragraphs.some((p) => p.id === item.id));
  if (si < 0) return null;
  const section = outline[si]!;
  const pi = section.paragraphs.findIndex((p) => p.id === item.id);
  if (direction === 'up') {
    if (pi > 0) {
      return {
        kind: 'paragraph',
        id: item.id,
        sectionId: section.id,
        beforeId: section.paragraphs[pi - 1]!.id,
      };
    }
    const previous = outline[si - 1];
    return previous
      ? { kind: 'paragraph', id: item.id, sectionId: previous.id, beforeId: null }
      : null;
  }
  if (pi < section.paragraphs.length - 1) {
    return {
      kind: 'paragraph',
      id: item.id,
      sectionId: section.id,
      beforeId: section.paragraphs[pi + 2]?.id ?? null,
    };
  }
  const next = outline[si + 1];
  return next
    ? {
        kind: 'paragraph',
        id: item.id,
        sectionId: next.id,
        beforeId: next.paragraphs[0]?.id ?? null,
      }
    : null;
}

export interface SentenceItem {
  id: string;
  text: string;
}

export interface SentenceOutlineSection {
  id: string;
  title: string;
  paragraphs: { id: string; sentences: SentenceItem[] }[];
}

/** Phrases de l'essai, rangées par section et paragraphe (panneau Réécriture). */
export function sentencesOutline(doc: PMNode): SentenceOutlineSection[] {
  const sections: SentenceOutlineSection[] = [];
  doc.forEach((section) => {
    const out: SentenceOutlineSection = { id: String(section.attrs.id), title: '', paragraphs: [] };
    section.forEach((child) => {
      if (child.type.name === NODE.sectionTitle) {
        out.title = child.textContent;
        return;
      }
      const sentences: SentenceItem[] = [];
      child.forEach((textNode) => {
        const id = textNode.marks.find((m) => m.type.name === 'sentence')?.attrs.id as
          string | undefined;
        if (!id) return;
        const last = sentences.at(-1);
        if (last?.id === id) last.text += textNode.text ?? '';
        else sentences.push({ id, text: textNode.text ?? '' });
      });
      out.paragraphs.push({ id: String(child.attrs.id), sentences });
    });
    sections.push(out);
  });
  return sections;
}
