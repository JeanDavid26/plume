import { Schema } from 'mongoose';
import type { MistakeCategory, MistakeStatus, OwnerId } from '@plume/shared';

export const MISTAKE_MODEL = 'Mistake';

export interface MistakeDoc {
  _id: string;
  ownerId: OwnerId;
  category: MistakeCategory;
  example: string;
  correction: string;
  rule: string;
  status: MistakeStatus;
  essayId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export const MistakeSchema = new Schema<MistakeDoc>(
  {
    _id: { type: String, required: true },
    ownerId: { type: String, required: true },
    category: { type: String, required: true },
    example: { type: String, required: true },
    correction: { type: String, default: '' },
    rule: { type: String, default: '' },
    status: { type: String, required: true },
    essayId: { type: String },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: 'mistakes', versionKey: false, minimize: false },
);

// Carnet d'un propriétaire, dans l'ordre d'ajout
MistakeSchema.index({ ownerId: 1, createdAt: 1 });
