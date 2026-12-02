import { z } from 'zod';
import {
  EssayId,
  IsoDate,
  OwnerIdSchema,
  ParagraphId,
  SectionId,
  SentenceId,
  VariantId,
} from './common.js';

export const MARKS = ['bold', 'italic', 'underline'] as const;
export const Mark = z.enum(MARKS);
export type Mark = z.infer<typeof Mark>;

/** Morceau de texte avec une mise en forme homogène. */
export const Run = z.object({
  text: z.string().min(1),
  marks: z.array(Mark),
});
export type Run = z.infer<typeof Run>;

export const Variant = z.object({
  id: VariantId,
  runs: z.array(Run),
  createdAt: IsoDate,
});
export type Variant = z.infer<typeof Variant>;

export const Sentence = z.object({
  id: SentenceId,
  activeVariantId: VariantId,
  variants: z.array(Variant).min(1),
});
export type Sentence = z.infer<typeof Sentence>;

export const Paragraph = z.object({
  id: ParagraphId,
  sentences: z.array(Sentence),
});
export type Paragraph = z.infer<typeof Paragraph>;

export const SECTION_TITLE_MAX = 300;
export const ESSAY_TITLE_MAX = 200;

export const Section = z.object({
  id: SectionId,
  /** Peut être vide (introduction sans titre). */
  title: z.string().max(SECTION_TITLE_MAX),
  paragraphs: z.array(Paragraph),
});
export type Section = z.infer<typeof Section>;

/**
 * Étape d'un essai dans la méthode d'écriture (docs/methode.md), puis « terminé ».
 * Les essais enregistrés avant l'ajout du champ sont lus au cadrage.
 */
export const ESSAY_STAGES = [
  'cadrage',
  'outline',
  'produce',
  'rewrite',
  'reorder',
  'relecture',
  'done',
] as const;
export const EssayStage = z.enum(ESSAY_STAGES);
export type EssayStage = z.infer<typeof EssayStage>;

export const ESSAY_STAGE_LABELS: Record<EssayStage, string> = {
  cadrage: 'Cadrage',
  outline: 'Plan',
  produce: 'Premier jet',
  rewrite: 'Réécriture',
  reorder: 'Réorganisation',
  relecture: 'Relecture',
  done: 'Terminé',
};

/** Étape suivante, ou null pour un essai terminé. */
export function nextStage(stage: EssayStage): EssayStage | null {
  return ESSAY_STAGES[ESSAY_STAGES.indexOf(stage) + 1] ?? null;
}

export const Essay = z.object({
  id: EssayId,
  ownerId: OwnerIdSchema,
  title: z.string().max(ESSAY_TITLE_MAX),
  stage: EssayStage.default('cadrage'),
  sections: z.array(Section).min(1),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Essay = z.infer<typeof Essay>;

/** Ligne de la liste des essais. */
export const EssaySummary = Essay.pick({
  id: true,
  title: true,
  stage: true,
  createdAt: true,
  updatedAt: true,
}).extend({ wordCount: z.number().int().nonnegative() });
export type EssaySummary = z.infer<typeof EssaySummary>;

export const CreateEssayRequest = z.object({
  id: EssayId.optional(),
  title: z.string().max(ESSAY_TITLE_MAX).optional(),
});
export type CreateEssayRequest = z.infer<typeof CreateEssayRequest>;

/** Corps de `PATCH /essays/:id` : titre, étape, ou les deux. */
export const UpdateEssayRequest = z
  .object({
    title: z.string().max(ESSAY_TITLE_MAX).optional(),
    stage: EssayStage.optional(),
  })
  .refine((body) => body.title !== undefined || body.stage !== undefined, {
    message: 'Rien à modifier',
  });
export type UpdateEssayRequest = z.infer<typeof UpdateEssayRequest>;
