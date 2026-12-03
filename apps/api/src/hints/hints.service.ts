import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import {
  checkHint,
  collectIds,
  Hint,
  newId,
  sentenceText,
  type CreateHintRequest,
  type Essay,
  type HintView,
  type UpdateHintRequest,
} from '@plume/shared';
import { toIso } from '../common/dates';
import { essayFromDoc } from '../essays/essay.mapper';
import { ESSAY_MODEL, type EssayDoc } from '../essays/essay.schema';
import { HINT_MODEL, type HintDoc } from './hint.schema';

function hintFromDoc(doc: HintDoc): Hint {
  const { _id, createdAt, updatedAt, ...rest } = doc;
  return Hint.parse({ id: _id, ...rest, createdAt: toIso(createdAt), updatedAt: toIso(updatedAt) });
}

/**
 * Indices de l'aide à l'écriture. Chaque indice reçu est vérifié contre le texte enregistré
 * de sa phrase (`checkHint`) : un indice qui donne la correction est refusé (422), avec un
 * message qui dit au modèle quoi changer.
 */
@Injectable()
export class HintsService {
  constructor(
    @InjectModel(HINT_MODEL) private readonly hintModel: Model<HintDoc>,
    @InjectModel(ESSAY_MODEL) private readonly essayModel: Model<EssayDoc>,
  ) {}

  async create(ownerId: string, input: CreateHintRequest): Promise<HintView> {
    const essay = await this.essay(ownerId, input.essayId);
    const sentence = essay.sections
      .flatMap((s) => s.paragraphs)
      .flatMap((p) => p.sentences)
      .find((s) => s.id === input.sentenceId);
    if (!sentence) {
      throw new UnprocessableEntityException(
        `La phrase ${input.sentenceId} n'existe pas dans l'essai`,
      );
    }
    const errors = checkHint(input, sentenceText(sentence));
    if (errors.length) throw new UnprocessableEntityException(errors.join(' '));

    // Le même indice déjà ouvert n'est pas dupliqué (relecture relancée)
    const existing = await this.hintModel
      .findOne({
        essayId: input.essayId,
        sentenceId: input.sentenceId,
        category: input.category,
        quote: input.quote.trim(),
        status: 'open',
      })
      .lean();
    if (existing) return { ...hintFromDoc(existing), orphan: false };

    const now = new Date();
    const doc: HintDoc = {
      _id: newId('hint'),
      ownerId,
      ...input,
      quote: input.quote.trim(),
      question: input.question.trim(),
      explanation: input.explanation.trim(),
      level: 1,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    await this.hintModel.create(doc);
    return { ...hintFromDoc(doc), orphan: false };
  }

  /** Indices d'un essai ; `orphan` si leur phrase a disparu. */
  async list(ownerId: string, essayId: string): Promise<HintView[]> {
    const ids = collectIds(await this.essay(ownerId, essayId));
    const docs = await this.hintModel.find({ essayId }).sort({ createdAt: 1, _id: 1 }).lean();
    return docs.map((doc) => ({ ...hintFromDoc(doc), orphan: !ids.sentences.has(doc.sentenceId) }));
  }

  async update(ownerId: string, id: string, patch: UpdateHintRequest): Promise<Hint> {
    const doc = await this.hintModel
      .findOneAndUpdate(
        { _id: id, ownerId },
        { ...patch, updatedAt: new Date() },
        { returnDocument: 'after' },
      )
      .lean();
    if (!doc) throw new NotFoundException(`Indice ${id} introuvable`);
    return hintFromDoc(doc);
  }

  /** Nombre d'indices ajoutés à un essai depuis une date (bilan d'une relecture). */
  countSince(essayId: string, since: Date): Promise<number> {
    return this.hintModel.countDocuments({ essayId, createdAt: { $gte: since } });
  }

  async deleteByEssay(essayId: string, session: ClientSession): Promise<void> {
    await this.hintModel.deleteMany({ essayId }, { session });
  }

  private async essay(ownerId: string, id: string): Promise<Essay> {
    const doc = await this.essayModel.findOne({ _id: id, ownerId }).lean();
    if (!doc) throw new NotFoundException(`Essai ${id} introuvable`);
    return essayFromDoc(doc);
  }
}
