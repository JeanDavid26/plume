import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import { newId, type Note } from '@plume/shared';
import { fromIso } from '../common/dates';
import { NOTE_MODEL, type NoteDoc } from './note.schema';

export function noteToDoc(note: Note): NoteDoc {
  const { id, createdAt, updatedAt, ...rest } = note;
  return { _id: id, ...rest, createdAt: fromIso(createdAt), updatedAt: fromIso(updatedAt) };
}

/**
 * Accès à la collection des notes. Le contrôleur REST arrive avec la feature Notes ;
 * ce service sert déjà au module essays (save for later, suppression, duplication).
 */
@Injectable()
export class NotesService {
  constructor(@InjectModel(NOTE_MODEL) private readonly noteModel: Model<NoteDoc>) {}

  /** Création ou remplacement idempotent (rejeu de la file hors ligne). */
  async upsertMany(notes: readonly Note[], session: ClientSession): Promise<void> {
    if (notes.length === 0) return;
    await this.noteModel.bulkWrite(
      notes.map((note) => ({
        replaceOne: { filter: { _id: note.id }, replacement: noteToDoc(note), upsert: true },
      })),
      { session },
    );
  }

  async deleteByEssay(essayId: string, session: ClientSession): Promise<void> {
    await this.noteModel.deleteMany({ essayId }, { session });
  }

  /** Copie les notes d'un essai vers un autre, en remappant les cibles (IDs inconnus inchangés). */
  async copyToEssay(params: {
    fromEssayId: string;
    toEssayId: string;
    idMap: ReadonlyMap<string, string>;
    now: Date;
    session: ClientSession;
  }): Promise<void> {
    const notes = await this.noteModel
      .find({ essayId: params.fromEssayId })
      .session(params.session)
      .lean();
    if (notes.length === 0) return;
    await this.noteModel.insertMany(
      notes.map((note) => ({
        ...note,
        _id: newId('note'),
        essayId: params.toEssayId,
        target: { ...note.target, id: params.idMap.get(note.target.id) ?? note.target.id },
        createdAt: params.now,
        updatedAt: params.now,
      })),
      { session: params.session },
    );
  }
}
