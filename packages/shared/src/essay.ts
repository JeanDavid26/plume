import { firstVariantId, type IdGenerator } from './ids.js';
import type { OwnerId } from './owner.js';
import { countWords, runsToText } from './runs.js';
import type { Essay, EssaySummary, Paragraph, Run, Sentence, Variant } from './schemas/essay.js';

/** Nouvel essai : une section sans titre contenant un paragraphe vide. */
export function createEssay(params: {
  id: string;
  /** Utilisateur propriétaire. */
  ownerId: OwnerId;
  title?: string;
  now: string;
  newId: IdGenerator;
}): Essay {
  return {
    id: params.id,
    ownerId: params.ownerId,
    title: params.title ?? '',
    stage: 'cadrage',
    sections: [
      {
        id: params.newId('section'),
        title: '',
        paragraphs: [{ id: params.newId('paragraph'), sentences: [] }],
      },
    ],
    createdAt: params.now,
    updatedAt: params.now,
  };
}

/** Nouvelle phrase avec une seule variante (dont l'ID est dérivé de celui de la phrase). */
export function createSentence(id: string, runs: Run[], now: string): Sentence {
  const variantId = firstVariantId(id);
  return { id, activeVariantId: variantId, variants: [{ id: variantId, runs, createdAt: now }] };
}

export function activeVariant(sentence: Sentence): Variant {
  return sentence.variants.find((v) => v.id === sentence.activeVariantId) ?? sentence.variants[0]!;
}

export function sentenceText(sentence: Sentence): string {
  return runsToText(activeVariant(sentence).runs);
}

export function paragraphText(paragraph: Paragraph): string {
  return paragraph.sentences.map(sentenceText).join('');
}

export function essayWordCount(essay: Essay): number {
  let count = 0;
  for (const section of essay.sections) {
    for (const paragraph of section.paragraphs) count += countWords(paragraphText(paragraph));
  }
  return count;
}

export function toEssaySummary(essay: Essay): EssaySummary {
  return {
    id: essay.id,
    title: essay.title,
    stage: essay.stage,
    createdAt: essay.createdAt,
    updatedAt: essay.updatedAt,
    wordCount: essayWordCount(essay),
  };
}

export interface EssayIds {
  sections: Set<string>;
  paragraphs: Set<string>;
  sentences: Set<string>;
}

/** Tous les IDs ciblables de l'essai (pour calculer le statut orphelin des notes). */
export function collectIds(essay: Essay): EssayIds {
  const ids: EssayIds = { sections: new Set(), paragraphs: new Set(), sentences: new Set() };
  for (const section of essay.sections) {
    ids.sections.add(section.id);
    for (const paragraph of section.paragraphs) {
      ids.paragraphs.add(paragraph.id);
      for (const sentence of paragraph.sentences) ids.sentences.add(sentence.id);
    }
  }
  return ids;
}

/** Vérifie l'unicité des IDs dans l'essai ; renvoie la liste des problèmes (vide si tout va bien). */
export function checkEssayInvariants(essay: Essay): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  const check = (id: string, what: string) => {
    if (seen.has(id)) issues.push(`${what} ${id} en double`);
    seen.add(id);
  };
  if (essay.sections.length === 0) issues.push('aucune section');
  for (const section of essay.sections) {
    check(section.id, 'section');
    for (const paragraph of section.paragraphs) {
      check(paragraph.id, 'paragraphe');
      for (const sentence of paragraph.sentences) {
        check(sentence.id, 'phrase');
        const variantIds = new Set<string>();
        for (const v of sentence.variants) {
          if (variantIds.has(v.id)) issues.push(`variante ${v.id} en double dans ${sentence.id}`);
          variantIds.add(v.id);
        }
        if (!variantIds.has(sentence.activeVariantId)) {
          issues.push(`variante active ${sentence.activeVariantId} absente de ${sentence.id}`);
        }
      }
    }
  }
  return issues;
}

/**
 * Copie un essai en régénérant tous ses IDs (sections, paragraphes, phrases, variantes).
 * `idMap` associe chaque ancien ID (essai compris) au nouveau, pour remapper les cibles des notes.
 */
export function duplicateEssay(
  essay: Essay,
  params: { id: string; title: string; now: string; newId: IdGenerator },
): { essay: Essay; idMap: Map<string, string> } {
  const idMap = new Map<string, string>([[essay.id, params.id]]);
  const remap = (oldId: string, kind: 'section' | 'paragraph' | 'sentence') => {
    const id = params.newId(kind);
    idMap.set(oldId, id);
    return id;
  };

  const sections = essay.sections.map((section) => ({
    id: remap(section.id, 'section'),
    title: section.title,
    paragraphs: section.paragraphs.map((paragraph) => ({
      id: remap(paragraph.id, 'paragraph'),
      sentences: paragraph.sentences.map((sentence) => {
        const sentenceId = remap(sentence.id, 'sentence');
        const variantIds = new Map<string, string>();
        const variants = sentence.variants.map((variant) => {
          // La première variante garde son ID dérivé de celui de la phrase
          const id =
            variant.id === firstVariantId(sentence.id)
              ? firstVariantId(sentenceId)
              : params.newId('variant');
          variantIds.set(variant.id, id);
          return { ...structuredClone(variant), id };
        });
        return {
          id: sentenceId,
          activeVariantId: variantIds.get(sentence.activeVariantId) ?? variants[0]!.id,
          variants,
        };
      }),
    })),
  }));

  return {
    essay: {
      id: params.id,
      ownerId: essay.ownerId,
      title: params.title,
      // La copie reprend l'étape de l'original
      stage: essay.stage,
      sections,
      createdAt: params.now,
      updatedAt: params.now,
    },
    idMap,
  };
}

/** Vrai si la cible d'une note n'existe plus dans l'essai (la note est alors « orpheline »). */
export function isOrphanTarget(
  target: { kind: 'essay' | 'section' | 'paragraph' | 'sentence'; id: string },
  essayId: string,
  ids: EssayIds,
): boolean {
  switch (target.kind) {
    case 'essay':
      return target.id !== essayId;
    case 'section':
      return !ids.sections.has(target.id);
    case 'paragraph':
      return !ids.paragraphs.has(target.id);
    case 'sentence':
      return !ids.sentences.has(target.id);
  }
}
