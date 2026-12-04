import { z } from 'zod';
import { ParagraphId, SectionId, SentenceId, VariantId } from './common.js';
import { ESSAY_TITLE_MAX, Run, SECTION_TITLE_MAX, Variant } from './essay.js';
import { Note } from './note.js';

/**
 * Opérations de sauvegarde ciblées, envoyées par lots à `POST /essays/:id/ops`.
 * Le client compare le document à son dernier état sauvegardé et n'envoie que
 * les paragraphes modifiés, plus le squelette si l'ordre ou l'appartenance a changé.
 */
export const SetTitleOp = z.object({
  type: z.literal('setTitle'),
  title: z.string().max(ESSAY_TITLE_MAX),
});

/** Squelette complet (IDs + titres). Un paragraphe absent du squelette est supprimé. */
export const SetStructureOp = z.object({
  type: z.literal('setStructure'),
  sections: z
    .array(
      z.object({
        id: SectionId,
        title: z.string().max(SECTION_TITLE_MAX),
        paragraphIds: z.array(ParagraphId),
      }),
    )
    .min(1),
});

/** Contenu d'un paragraphe : la variante active de chaque phrase, dans l'ordre. */
export const SetParagraphOp = z.object({
  type: z.literal('setParagraph'),
  paragraphId: ParagraphId,
  sentences: z.array(z.object({ id: SentenceId, runs: z.array(Run) })),
});

export const AddVariantOp = z.object({
  type: z.literal('addVariant'),
  sentenceId: SentenceId,
  variant: Variant,
});

export const UpdateVariantOp = z.object({
  type: z.literal('updateVariant'),
  sentenceId: SentenceId,
  variantId: VariantId,
  runs: z.array(Run),
});

export const ActivateVariantOp = z.object({
  type: z.literal('activateVariant'),
  sentenceId: SentenceId,
  variantId: VariantId,
});

/** Supprime une variante inactive (la variante active, qui porte le texte, ne se supprime pas). */
export const DeleteVariantOp = z.object({
  type: z.literal('deleteVariant'),
  sentenceId: SentenceId,
  variantId: VariantId,
});

/** Crée la note dans la même transaction que le retrait du texte (envoyé dans le même lot). */
export const SaveForLaterOp = z.object({
  type: z.literal('saveForLater'),
  note: Note,
});

export const EssayOp = z.discriminatedUnion('type', [
  SetTitleOp,
  SetStructureOp,
  SetParagraphOp,
  AddVariantOp,
  UpdateVariantOp,
  ActivateVariantOp,
  DeleteVariantOp,
  SaveForLaterOp,
]);
export type EssayOp = z.infer<typeof EssayOp>;

export const MAX_OPS_PER_BATCH = 500;

export const ApplyOpsRequest = z.object({
  ops: z.array(EssayOp).min(1).max(MAX_OPS_PER_BATCH),
});
export type ApplyOpsRequest = z.infer<typeof ApplyOpsRequest>;
