import { Essay, essayWordCount } from '@plume/shared';
import { fromIso, toIso } from '../common/dates';
import type { EssayDoc } from './essay.schema';

export function essayFromDoc(doc: EssayDoc): Essay {
  // Zod retire les champs propres au stockage et garantit la forme renvoyée par l'API
  return Essay.parse({
    id: doc._id,
    ownerId: doc.ownerId,
    title: doc.title,
    stage: doc.stage,
    sections: doc.sections,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  });
}

export function essayToDoc(essay: Essay): EssayDoc {
  return {
    _id: essay.id,
    ownerId: essay.ownerId,
    title: essay.title,
    stage: essay.stage,
    sections: essay.sections,
    wordCount: essayWordCount(essay),
    createdAt: fromIso(essay.createdAt),
    updatedAt: fromIso(essay.updatedAt),
  };
}
