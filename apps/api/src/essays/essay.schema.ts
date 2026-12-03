import { Schema } from 'mongoose';
import type { EssayStage, OwnerId, Section } from '@plume/shared';

export const ESSAY_MODEL = 'Essay';

export interface EssayDoc {
  _id: string;
  ownerId: OwnerId;
  title: string;
  /** Absent sur les essais enregistrés avant l'ajout des étapes (lu comme « cadrage »). */
  stage?: EssayStage;
  sections: Section[];
  /** Dénormalisé à chaque écriture pour la liste des essais. */
  wordCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const RunSchema = new Schema(
  { text: { type: String, required: true }, marks: { type: [String], default: [] } },
  { _id: false },
);
const VariantSchema = new Schema(
  {
    id: { type: String, required: true },
    runs: { type: [RunSchema], default: [] },
    createdAt: { type: String, required: true },
  },
  { _id: false },
);
const SentenceSchema = new Schema(
  {
    id: { type: String, required: true },
    activeVariantId: { type: String, required: true },
    variants: { type: [VariantSchema], default: [] },
  },
  { _id: false },
);
const ParagraphSchema = new Schema(
  { id: { type: String, required: true }, sentences: { type: [SentenceSchema], default: [] } },
  { _id: false },
);
const SectionSchema = new Schema(
  {
    id: { type: String, required: true },
    title: { type: String, default: '' },
    paragraphs: { type: [ParagraphSchema], default: [] },
  },
  { _id: false },
);

/**
 * La structure de l'essai est embarquée dans un seul document (un essai reste très loin
 * de la limite de 16 Mo). La validation fine est faite par Zod avant chaque écriture.
 */
export const EssaySchema = new Schema<EssayDoc>(
  {
    _id: { type: String, required: true },
    ownerId: { type: String, required: true },
    title: { type: String, default: '' },
    stage: { type: String },
    sections: { type: [SectionSchema], default: [] },
    wordCount: { type: Number, default: 0 },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: 'essays', versionKey: false, minimize: false },
);

// Liste des essais, du plus récent au plus ancien
EssaySchema.index({ ownerId: 1, updatedAt: -1 });
