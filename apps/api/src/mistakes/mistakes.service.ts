import { createHash } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { ID_PREFIXES, Mistake, STARTER_MISTAKES, type UpsertMistakeRequest } from '@plume/shared';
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
 * ID d'une entrée du carnet de départ pour un utilisateur : dérivé (stable) de l'ID de départ
 * et du compte, pour qu'un second import ne duplique rien et que deux comptes ne se gênent pas.
 */
export function starterMistakeId(starterId: string, ownerId: string): string {
  const digest = createHash('sha256').update(`${ownerId}:${starterId}`).digest('base64url');
  return `${ID_PREFIXES.mistake}_${digest.replace(/[^A-Za-z0-9]/g, '').slice(0, 16)}`;
}

/**
 * Carnet d'erreurs : propre à l'auteur, pas à un essai. L'essai d'origine d'un exemple
 * (`essayId`) n'est qu'une indication : l'entrée reste si l'essai est supprimé.
 */
@Injectable()
export class MistakesService {
  constructor(@InjectModel(MISTAKE_MODEL) private readonly model: Model<MistakeDoc>) {}

  async list(ownerId: string): Promise<Mistake[]> {
    const docs = await this.model.find({ ownerId }).sort({ createdAt: 1, _id: 1 }).lean();
    return docs.map(mistakeFromDoc);
  }

  /** Création ou mise à jour (idempotent) ; la date de création est conservée. */
  async upsert(ownerId: string, id: string, input: UpsertMistakeRequest): Promise<Mistake> {
    const existing = await this.model.findById(id, { createdAt: 1, ownerId: 1 }).lean();
    if (existing && existing.ownerId !== ownerId) throw new ConflictException('ID déjà utilisé');
    const now = new Date().toISOString();
    const mistake: Mistake = {
      id,
      ownerId,
      ...input,
      createdAt: existing ? toIso(existing.createdAt) : now,
      updatedAt: now,
    };
    await this.model.replaceOne({ _id: id }, mistakeToDoc(mistake), { upsert: true });
    return mistake;
  }

  /** Idempotent. */
  async remove(ownerId: string, id: string): Promise<void> {
    await this.model.deleteOne({ _id: id, ownerId });
  }

  /**
   * Ajoute les entrées du carnet de départ qui manquent, sans toucher à celles qui existent
   * (modifiées ou passées en « acquise ») : un second import ne change rien.
   */
  async importStarter(ownerId: string): Promise<Mistake[]> {
    const base = Date.now();
    await this.model.bulkWrite(
      STARTER_MISTAKES.map(({ id, ...input }, i) => {
        // Une milliseconde d'écart : l'ordre de priorité est l'ordre d'ajout
        const at = new Date(base + i);
        return {
          updateOne: {
            filter: { _id: starterMistakeId(id, ownerId), ownerId },
            update: {
              $setOnInsert: { ...input, ownerId, createdAt: at, updatedAt: at },
            },
            upsert: true,
          },
        };
      }),
    );
    return this.list(ownerId);
  }
}
