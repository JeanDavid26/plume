import { z } from 'zod';
import { EssayId, IsoDate, NoteId, OwnerIdSchema } from './common.js';

export const NOTE_TARGET_KINDS = ['essay', 'section', 'paragraph', 'sentence'] as const;
export const NoteTargetKind = z.enum(NOTE_TARGET_KINDS);
export type NoteTargetKind = z.infer<typeof NoteTargetKind>;

export const EXCERPT_MAX = 280;
export const NOTE_BODY_MAX = 100_000;

export const NoteTarget = z.object({
  kind: NoteTargetKind,
  /** ID de l'essai, de la section, du paragraphe ou de la phrase ciblée. */
  id: z.string().min(1),
  /** Extrait du texte ciblé, pour garder le contexte d'une note orpheline. */
  excerpt: z.string().max(EXCERPT_MAX).optional(),
});
export type NoteTarget = z.infer<typeof NoteTarget>;

export const NoteOrigin = z.discriminatedUnion('type', [
  z.object({ type: z.literal('manual') }),
  z.object({
    type: z.literal('savedForLater'),
    fromKind: z.enum(['sentence', 'paragraph']),
    fromId: z.string().min(1),
  }),
]);
export type NoteOrigin = z.infer<typeof NoteOrigin>;

export const Note = z.object({
  id: NoteId,
  ownerId: OwnerIdSchema,
  essayId: EssayId,
  target: NoteTarget,
  /** Markdown simple. */
  body: z.string().max(NOTE_BODY_MAX),
  origin: NoteOrigin,
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Note = z.infer<typeof Note>;

/** Note telle que renvoyée par l'API : `orphan` est calculé à la lecture. */
export const NoteView = Note.extend({ orphan: z.boolean() });
export type NoteView = z.infer<typeof NoteView>;

/** Corps de `PUT /notes/:id` (création ou mise à jour idempotente). */
export const UpsertNoteRequest = Note.pick({
  essayId: true,
  target: true,
  body: true,
  origin: true,
});
export type UpsertNoteRequest = z.infer<typeof UpsertNoteRequest>;

export const ListNotesQuery = z.object({
  essayId: EssayId,
  kind: NoteTargetKind.optional(),
  targetId: z.string().min(1).optional(),
});
export type ListNotesQuery = z.infer<typeof ListNotesQuery>;
