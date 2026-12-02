import { z } from 'zod';
import { EssayId, HintId, IsoDate, OwnerIdSchema, SentenceId } from './common.js';
import { MistakeCategory } from './mistake.js';

export const HINT_QUOTE_MAX = 120;
export const HINT_QUESTION_MAX = 240;
export const HINT_EXPLANATION_MAX = 400;

/**
 * Niveau d'aide affiché, révélé à la demande de l'auteur :
 * 1 : signaler (la phrase et la catégorie, avec une question) ;
 * 2 : localiser (le passage est souligné) ;
 * 3 : expliquer (la règle).
 */
export const HintLevel = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type HintLevel = z.infer<typeof HintLevel>;

/** « open » : à traiter ; « fixed » : corrigé par l'auteur ; « dismissed » : ignoré. */
export const HintStatus = z.enum(['open', 'fixed', 'dismissed']);
export type HintStatus = z.infer<typeof HintStatus>;

/** Indice de l'aide à l'écriture : il pointe une erreur, il ne la corrige jamais. */
export const Hint = z.object({
  id: HintId,
  ownerId: OwnerIdSchema,
  essayId: EssayId,
  sentenceId: SentenceId,
  category: MistakeCategory,
  /** Passage visé, cité tel quel depuis la phrase. */
  quote: z.string().trim().min(1).max(HINT_QUOTE_MAX),
  /** Question qui fait chercher l'auteur (niveau 1). */
  question: z.string().trim().min(1).max(HINT_QUESTION_MAX),
  /** Rappel de la règle, sans la correction (niveau 3). */
  explanation: z.string().trim().min(1).max(HINT_EXPLANATION_MAX),
  level: HintLevel,
  status: HintStatus,
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Hint = z.infer<typeof Hint>;

/** Indice tel que renvoyé par l'API : `orphan` si sa phrase n'existe plus. */
export const HintView = Hint.extend({ orphan: z.boolean() });
export type HintView = z.infer<typeof HintView>;

/** Corps de `POST /hints` (outil `add_hint` du serveur MCP). */
export const CreateHintRequest = Hint.pick({
  essayId: true,
  sentenceId: true,
  category: true,
  quote: true,
  question: true,
  explanation: true,
});
export type CreateHintRequest = z.infer<typeof CreateHintRequest>;

/** Corps de `PATCH /hints/:id`. */
export const UpdateHintRequest = z
  .object({ level: HintLevel.optional(), status: HintStatus.optional() })
  .refine((b) => b.level !== undefined || b.status !== undefined, {
    message: 'Rien à modifier',
  });
export type UpdateHintRequest = z.infer<typeof UpdateHintRequest>;

/** Corps de `POST /essays/:id/reviews` : relecture d'une section. */
export const StartReviewRequest = z.object({ sectionId: z.string().min(1) });
export type StartReviewRequest = z.infer<typeof StartReviewRequest>;

export const ReviewStatus = z.enum(['running', 'done', 'failed']);
export type ReviewStatus = z.infer<typeof ReviewStatus>;

/** Relecture en cours ou terminée (gardée en mémoire par l'API). */
export const Review = z.object({
  id: z.string().min(1),
  essayId: EssayId,
  sectionId: z.string().min(1),
  status: ReviewStatus,
  /** Indices ajoutés par cette relecture. */
  hintCount: z.number().int().nonnegative(),
  error: z.string().optional(),
  startedAt: IsoDate,
  finishedAt: IsoDate.optional(),
});
export type Review = z.infer<typeof Review>;
