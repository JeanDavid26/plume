import type { Node as PMNode, Schema } from '@tiptap/pm/model';
import {
  activeVariant,
  MARKS,
  normalizeRuns,
  type Essay,
  type Mark,
  type Run,
} from '@plume/shared';
import { essaySchema, NODE } from './schema.js';

/** Contenu de l'éditeur, au format du modèle : la variante active de chaque phrase. */
export interface ContentSentence {
  id: string;
  runs: Run[];
}
export interface ContentParagraph {
  id: string;
  sentences: ContentSentence[];
}
export interface ContentSection {
  id: string;
  title: string;
  paragraphs: ContentParagraph[];
}
export interface EssayContent {
  sections: ContentSection[];
}

/** Contenu de l'éditeur à partir d'un essai (variante active de chaque phrase). */
export function contentFromEssay(essay: Essay): EssayContent {
  return {
    sections: essay.sections.map((section) => ({
      id: section.id,
      title: section.title,
      paragraphs: section.paragraphs.map((paragraph) => ({
        id: paragraph.id,
        sentences: paragraph.sentences.map((s) => ({ id: s.id, runs: activeVariant(s).runs })),
      })),
    })),
  };
}

/**
 * Document ProseMirror construit à partir du contenu. Une section sans paragraphe reçoit
 * un paragraphe vide (le schéma en exige un) : `newParagraphId` fournit son ID.
 */
export function contentToDoc(
  content: EssayContent,
  newParagraphId: () => string,
  schema: Schema = essaySchema,
): PMNode {
  const paragraph = (p: ContentParagraph) =>
    schema.nodes.paragraph!.create(
      { id: p.id },
      p.sentences.flatMap((s) =>
        normalizeRuns(s.runs).map((run) =>
          schema.text(run.text, [
            schema.marks.sentence!.create({ id: s.id }),
            ...run.marks.map((m) => schema.marks[m]!.create()),
          ]),
        ),
      ),
    );

  return schema.nodes.doc!.create(
    null,
    content.sections.map((section) =>
      schema.nodes.section!.create({ id: section.id }, [
        schema.nodes.sectionTitle!.create(null, section.title ? schema.text(section.title) : null),
        ...(section.paragraphs.length > 0
          ? section.paragraphs.map(paragraph)
          : [paragraph({ id: newParagraphId(), sentences: [] })]),
      ]),
    ),
  );
}

export class UnsegmentedTextError extends Error {
  constructor(readonly paragraphId: string) {
    super(`Le paragraphe ${paragraphId} contient du texte sans phrase : segmenter avant de lire`);
  }
}

const FORMAT_MARKS = new Set<string>(MARKS);

/**
 * Contenu (format du modèle) d'un document ProseMirror. Le texte doit être entièrement
 * segmenté (chaque caractère porte un mark `sentence`) : sinon `UnsegmentedTextError`.
 */
export function docToContent(doc: PMNode): EssayContent {
  const sections: ContentSection[] = [];
  doc.forEach((sectionNode) => {
    const section: ContentSection = {
      id: String(sectionNode.attrs.id),
      title: '',
      paragraphs: [],
    };
    sectionNode.forEach((child) => {
      if (child.type.name === NODE.sectionTitle) {
        section.title = child.textContent;
        return;
      }
      const paragraph: ContentParagraph = { id: String(child.attrs.id), sentences: [] };
      child.forEach((textNode) => {
        const sentenceId = textNode.marks.find((m) => m.type.name === 'sentence')?.attrs.id as
          string | undefined;
        if (!sentenceId) throw new UnsegmentedTextError(paragraph.id);
        const run: Run = {
          text: textNode.text ?? '',
          marks: textNode.marks
            .map((m) => m.type.name)
            .filter((name): name is Mark => FORMAT_MARKS.has(name)),
        };
        const last = paragraph.sentences.at(-1);
        if (last?.id === sentenceId) last.runs.push(run);
        else paragraph.sentences.push({ id: sentenceId, runs: [run] });
      });
      for (const s of paragraph.sentences) s.runs = normalizeRuns(s.runs);
      section.paragraphs.push(paragraph);
    });
    sections.push(section);
  });
  return { sections };
}
