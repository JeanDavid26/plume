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

export const Essay = z.object({
  id: EssayId,
  ownerId: OwnerIdSchema,
  title: z.string().max(ESSAY_TITLE_MAX),
  sections: z.array(Section).min(1),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Essay = z.infer<typeof Essay>;

/** Ligne de la liste des essais. */
export const EssaySummary = Essay.pick({
  id: true,
  title: true,
  createdAt: true,
  updatedAt: true,
}).extend({ wordCount: z.number().int().nonnegative() });
export type EssaySummary = z.infer<typeof EssaySummary>;

export const CreateEssayRequest = z.object({
  id: EssayId.optional(),
  title: z.string().max(ESSAY_TITLE_MAX).optional(),
});
export type CreateEssayRequest = z.infer<typeof CreateEssayRequest>;

export const UpdateEssayRequest = z.object({
  title: z.string().max(ESSAY_TITLE_MAX),
});
export type UpdateEssayRequest = z.infer<typeof UpdateEssayRequest>;
