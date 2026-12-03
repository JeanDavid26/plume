import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import {
  collectIds,
  isOrphanTarget,
  newId,
  Note,
  type Essay,
  type EssayIds,
  type ListNotesQuery,
  type NoteView,
  type UpsertNoteRequest,
} from '@plume/shared';
import { fromIso, toIso } from '../common/dates';
import { ESSAY_MODEL, type EssayDoc } from '../essays/essay.schema';
import { NOTE_MODEL, type NoteDoc } from './note.schema';

export function noteToDoc(note: Note): NoteDoc {
  const { id, createdAt, updatedAt, ...rest } = note;
  return { _id: id, ...rest, createdAt: fromIso(createdAt), updatedAt: fromIso(updatedAt) };
}

export function noteFromDoc(doc: NoteDoc): Note {
  const { _id, createdAt, updatedAt, ...rest } = doc;
  // Zod retire les champs de stockage et garantit la forme renvoyée par l'API
  return Note.parse({ id: _id, ...rest, createdAt: toIso(createdAt), updatedAt: toIso(updatedAt) });
}

/**
 * Notes d'un essai. Le statut « orpheline » (cible disparue) est calculé à la lecture à
 * partir de l'essai enregistré, jamais stocké : une note ne se perd jamais, et elle se
 * rattache d'elle-même si sa cible revient (undo).
 */
@Injectable()
export class NotesService {
  constructor(
    @InjectModel(NOTE_MODEL) private readonly noteModel: Model<NoteDoc>,
    @InjectModel(ESSAY_MODEL) private readonly essayModel: Model<EssayDoc>,
  ) {}

  /** Notes des essais de l'utilisateur seulement : l'essai d'un autre compte est introuvable. */
  async list(ownerId: string, query: ListNotesQuery): Promise<NoteView[]> {
    const ids = await this.essayIds(ownerId, query.essayId);
    const filter: Record<string, string> = { essayId: query.essayId };
    if (query.kind) filter['target.kind'] = query.kind;
    if (query.targetId) filter['target.id'] = query.targetId;
    const docs = await this.noteModel.find(filter).sort({ createdAt: 1 }).lean();
    return docs.map((doc) => this.view(noteFromDoc(doc), ids));
  }

  /** Création ou mise à jour (idempotent) ; la date de création est conservée. */
  async upsert(ownerId: string, id: string, input: UpsertNoteRequest): Promise<NoteView> {
    const ids = await this.essayIds(ownerId, input.essayId);
    const existing = await this.noteModel.findById(id).lean();
    if (existing && existing.ownerId !== ownerId) throw new ConflictException('ID déjà utilisé');
    if (existing && existing.essayId !== input.essayId) {
      throw new BadRequestException(`La note ${id} appartient à un autre essai`);
    }
    const now = new Date().toISOString();
    const note: Note = {
      id,
      ownerId,
      ...input,
      createdAt: existing ? toIso(existing.createdAt) : now,
      updatedAt: now,
    };
    await this.noteModel.replaceOne({ _id: id }, noteToDoc(note), { upsert: true });
    return this.view(note, ids);
  }

  /** Idempotent. */
  async remove(ownerId: string, id: string): Promise<void> {
    await this.noteModel.deleteOne({ _id: id, ownerId });
  }

  private view(note: Note, ids: EssayIds): NoteView {
    return { ...note, orphan: isOrphanTarget(note.target, note.essayId, ids) };
  }

  private async essayIds(ownerId: string, essayId: string): Promise<EssayIds> {
    const essay = await this.essayModel.findOne({ _id: essayId, ownerId }, { sections: 1 }).lean();
    if (!essay) throw new NotFoundException(`Essai ${essayId} introuvable`);
    return collectIds({ sections: essay.sections } as Pick<Essay, 'sections'> as Essay);
  }

  /** Création ou remplacement idempotent (rejeu de la file hors ligne). */
  async upsertMany(ownerId: string, notes: readonly Note[], session: ClientSession): Promise<void> {
    if (notes.length === 0) return;
    // Filtre sur le propriétaire : l'ID d'une note d'un autre compte fait échouer le lot
    await this.noteModel.bulkWrite(
      notes.map((note) => ({
        replaceOne: {
          filter: { _id: note.id, ownerId },
          replacement: noteToDoc({ ...note, ownerId }),
          upsert: true,
        },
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
