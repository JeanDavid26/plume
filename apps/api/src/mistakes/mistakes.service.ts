import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  Mistake,
  LEGACY_OWNER_ID,
  STARTER_MISTAKES,
  type UpsertMistakeRequest,
} from '@plume/shared';
import { fromIso, toIso } from '../common/dates';
import { MISTAKE_MODEL, type MistakeDoc } from './mistake.schema';

export function mistakeToDoc(mistake: Mistake): MistakeDoc {
  const { id, createdAt, updatedAt, ...rest } = mistake;
  return { _id: id, ...rest, createdAt: fromIso(createdAt), updatedAt: fromIso(updatedAt) };
}

export function mistakeFromDoc(doc: MistakeDoc): Mistake {
  const { _id, createdAt, updatedAt, ...rest } = doc;
  return Mistake.parse({
    id: _id,
    ...rest,
    createdAt: toIso(createdAt),
    updatedAt: toIso(updatedAt),
  });
}

/**
 * Carnet d'erreurs : propre à l'auteur, pas à un essai. L'essai d'origine d'un exemple
 * (`essayId`) n'est qu'une indication : l'entrée reste si l'essai est supprimé.
 */
@Injectable()
export class MistakesService {
  constructor(@InjectModel(MISTAKE_MODEL) private readonly model: Model<MistakeDoc>) {}

  async list(): Promise<Mistake[]> {
    const docs = await this.model
      .find({ ownerId: LEGACY_OWNER_ID })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    return docs.map(mistakeFromDoc);
  }

  /** Création ou mise à jour (idempotent) ; la date de création est conservée. */
  async upsert(id: string, input: UpsertMistakeRequest): Promise<Mistake> {
    const existing = await this.model.findById(id, { createdAt: 1 }).lean();
    const now = new Date().toISOString();
    const mistake: Mistake = {
      id,
      ownerId: LEGACY_OWNER_ID,
      ...input,
      createdAt: existing ? toIso(existing.createdAt) : now,
      updatedAt: now,
    };
    await this.model.replaceOne({ _id: id }, mistakeToDoc(mistake), { upsert: true });
    return mistake;
  }

  /** Idempotent. */
  async remove(id: string): Promise<void> {
    await this.model.deleteOne({ _id: id });
  }

  /**
   * Ajoute les entrées du carnet de départ qui manquent, sans toucher à celles qui existent
   * (modifiées ou passées en « acquise ») : un second import ne change rien.
   */
  async importStarter(): Promise<Mistake[]> {
    const base = Date.now();
    await this.model.bulkWrite(
      STARTER_MISTAKES.map(({ id, ...input }, i) => {
        // Une milliseconde d'écart : l'ordre de priorité est l'ordre d'ajout
        const at = new Date(base + i);
        return {
          updateOne: {
            filter: { _id: id },
            update: {
              $setOnInsert: { ...input, ownerId: LEGACY_OWNER_ID, createdAt: at, updatedAt: at },
            },
            upsert: true,
          },
        };
      }),
    );
    return this.list();
  }
}
