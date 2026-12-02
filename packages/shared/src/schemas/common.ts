import { z } from 'zod';
import { ID_PREFIXES, type IdKind } from '../ids.js';

export const OwnerIdSchema = z.literal('me');
export const IsoDate = z.iso.datetime();

export function idSchema(kind: IdKind) {
  return z.string().regex(new RegExp(`^${ID_PREFIXES[kind]}_[A-Za-z0-9]{8,24}$`), {
    message: `ID de type "${kind}" invalide`,
  });
}

export const EssayId = idSchema('essay');
export const SectionId = idSchema('section');
export const ParagraphId = idSchema('paragraph');
export const SentenceId = idSchema('sentence');
export const VariantId = idSchema('variant');
export const NoteId = idSchema('note');
export const MistakeId = idSchema('mistake');
export const HintId = idSchema('hint');
