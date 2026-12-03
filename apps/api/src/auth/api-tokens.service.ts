import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  API_TOKEN_PREFIX,
  apiTokenHint,
  newId,
  type ApiToken,
  type CreatedApiToken,
} from '@plume/shared';
import { toIso } from '../common/dates';
import { API_TOKEN_MODEL, type ApiTokenDoc } from './auth.schema';
import { hashToken, randomToken } from './tokens';

/** Dernière utilisation : enregistrée au plus une fois par minute (pas une écriture par appel). */
const LAST_USED_RESOLUTION_MS = 60_000;

function tokenFromDoc(doc: ApiTokenDoc): ApiToken {
  return {
    id: doc._id,
    name: doc.name,
    hint: doc.hint,
    createdAt: toIso(doc.createdAt),
    lastUsedAt: doc.lastUsedAt ? toIso(doc.lastUsedAt) : null,
  };
}

/** Jetons personnels (brancher son propre Claude sur le serveur MCP de Plume). */
@Injectable()
export class ApiTokensService {
  constructor(@InjectModel(API_TOKEN_MODEL) private readonly model: Model<ApiTokenDoc>) {}

  async list(ownerId: string): Promise<ApiToken[]> {
    const docs = await this.model.find({ ownerId }).sort({ createdAt: 1, _id: 1 }).lean();
    return docs.map(tokenFromDoc);
  }

  /** Crée un jeton ; la valeur complète n'est renvoyée qu'ici. */
  async create(ownerId: string, name: string): Promise<CreatedApiToken> {
    const token = `${API_TOKEN_PREFIX}${randomToken()}`;
    const doc: ApiTokenDoc = {
      _id: newId('token'),
      ownerId,
      name,
      hash: hashToken(token),
      hint: apiTokenHint(token),
      createdAt: new Date(),
      lastUsedAt: null,
    };
    await this.model.create(doc);
    return { ...tokenFromDoc(doc), token };
  }

  /** Révocation, idempotente ; sans effet sur le jeton d'un autre compte. */
  async revoke(ownerId: string, id: string): Promise<void> {
    await this.model.deleteOne({ _id: id, ownerId });
  }

  /** Propriétaire d'un jeton valide (et note son utilisation), ou null. */
  async resolve(token: string): Promise<string | null> {
    const doc = await this.model.findOne({ hash: hashToken(token) }, { ownerId: 1 }).lean();
    if (!doc) return null;
    const now = new Date();
    await this.model.updateOne(
      {
        _id: doc._id,
        $or: [
          { lastUsedAt: null },
          { lastUsedAt: { $lt: new Date(now.getTime() - LAST_USED_RESOLUTION_MS) } },
        ],
      },
      { $set: { lastUsedAt: now } },
    );
    return doc.ownerId;
  }
}
