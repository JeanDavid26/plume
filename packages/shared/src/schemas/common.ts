import { z } from 'zod';
import { ID_PREFIXES, type IdKind } from '../ids.js';
import { LEGACY_OWNER_ID } from '../owner.js';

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
export const UserId = idSchema('user');
export const ApiTokenId = idSchema('token');

/** Propriétaire d'un document : un utilisateur, ou « me » tant que la migration n'a pas eu lieu. */
export const OwnerIdSchema = z.union([UserId, z.literal(LEGACY_OWNER_ID)]);
