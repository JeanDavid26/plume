import { Schema } from 'mongoose';
import type { NoteOrigin, NoteTarget, OwnerId } from '@plume/shared';

export const NOTE_MODEL = 'Note';

export interface NoteDoc {
  _id: string;
  ownerId: OwnerId;
  essayId: string;
  target: NoteTarget;
  body: string;
  origin: NoteOrigin;
  createdAt: Date;
  updatedAt: Date;
}

export const NoteSchema = new Schema<NoteDoc>(
  {
    _id: { type: String, required: true },
    ownerId: { type: String, required: true },
    essayId: { type: String, required: true },
    target: {
      _id: false,
      kind: { type: String, required: true },
      id: { type: String, required: true },
      excerpt: { type: String },
    },
    body: { type: String, default: '' },
    // Union discriminée validée par Zod en entrée : stockée telle quelle
    origin: { type: Schema.Types.Mixed, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: 'notes', versionKey: false, minimize: false },
);

// Notes d'un essai par cible (panneau contextuel), et notes récentes d'un essai
NoteSchema.index({ essayId: 1, 'target.kind': 1, 'target.id': 1 });
NoteSchema.index({ essayId: 1, updatedAt: -1 });
