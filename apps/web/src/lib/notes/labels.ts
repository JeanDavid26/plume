import type { NoteTargetKind } from '@plume/shared';

export const TARGET_LABELS: Record<NoteTargetKind, string> = {
  sentence: 'Phrase',
  paragraph: 'Paragraphe',
  section: 'Section',
  essay: 'Essai',
};

/** Libellé d'une note dont la cible a disparu. */
export const ORPHAN_LABELS: Record<NoteTargetKind, string> = {
  sentence: 'Phrase supprimée',
  paragraph: 'Paragraphe supprimé',
  section: 'Section supprimée',
  essay: 'Essai',
};
