import { Schema } from 'mongoose';
import type { HintLevel, HintStatus, MistakeCategory, OwnerId } from '@plume/shared';

export const HINT_MODEL = 'Hint';

export interface HintDoc {
  _id: string;
  ownerId: OwnerId;
  essayId: string;
  sentenceId: string;
  category: MistakeCategory;
  quote: string;
  question: string;
  explanation: string;
  level: HintLevel;
  status: HintStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const HintSchema = new Schema<HintDoc>(
  {
    _id: { type: String, required: true },
    ownerId: { type: String, required: true },
    essayId: { type: String, required: true },
    sentenceId: { type: String, required: true },
    category: { type: String, required: true },
    quote: { type: String, required: true },
    question: { type: String, required: true },
    explanation: { type: String, required: true },
    level: { type: Number, required: true },
    status: { type: String, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: 'hints', versionKey: false },
);

// Indices d'un essai, dans l'ordre d'arrivée
HintSchema.index({ essayId: 1, createdAt: 1 });
