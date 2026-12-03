import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Connection, Model } from 'mongoose';
import {
  applyOps,
  checkEssayInvariants,
  createEssay,
  duplicateEssay,
  Essay,
  essayToMarkdown,
  exportableFromEssay,
  exportFileName,
  newId,
  LEGACY_OWNER_ID,
  type EssayOp,
  type EssaySummary,
  type Note,
  type UpdateEssayRequest,
} from '@plume/shared';
import { toIso } from '../common/dates';
import { HintsService } from '../hints/hints.service';
import { NotesService } from '../notes/notes.service';
import { essayToDocx } from './essay-docx';
import { essayToPdf } from './essay-pdf';
import { essayFromDoc, essayToDoc } from './essay.mapper';
import { ESSAY_MODEL, type EssayDoc } from './essay.schema';

export interface ExportedFile {
  fileName: string;
  contentType: string;
  body: Buffer;
}

export interface ApplyOpsResult {
  updatedAt: string;
  wordCount: number;
}

@Injectable()
export class EssaysService {
  constructor(
    @InjectModel(ESSAY_MODEL) private readonly essayModel: Model<EssayDoc>,
    @InjectConnection() private readonly connection: Connection,
    private readonly notes: NotesService,
    private readonly hints: HintsService,
  ) {}

  async list(): Promise<EssaySummary[]> {
    const docs = await this.essayModel
      .find(
        { ownerId: LEGACY_OWNER_ID },
        { title: 1, stage: 1, wordCount: 1, createdAt: 1, updatedAt: 1 },
      )
      .sort({ updatedAt: -1 })
      .lean();
    return docs.map((d) => ({
      id: d._id,
      title: d.title,
      stage: d.stage ?? 'cadrage',
      wordCount: d.wordCount,
      createdAt: toIso(d.createdAt),
      updatedAt: toIso(d.updatedAt),
    }));
  }

  async get(id: string): Promise<Essay> {
    return essayFromDoc(await this.findDoc(id));
  }

  /** Idempotent : si l'ID fourni existe déjà, renvoie l'essai existant (rejeu hors ligne). */
  async create(input: {
    id?: string;
    title?: string;
  }): Promise<{ essay: Essay; created: boolean }> {
    if (input.id) {
      const existing = await this.essayModel.findById(input.id).lean();
      if (existing) return { essay: essayFromDoc(existing), created: false };
    }
    const essay = createEssay({
      id: input.id ?? newId('essay'),
      // Remplacé par l'utilisateur connecté quand l'authentification sera branchée
      ownerId: LEGACY_OWNER_ID,
      title: input.title ?? '',
      now: new Date().toISOString(),
      newId,
    });
    await this.essayModel.create(essayToDoc(essay));
    return { essay, created: true };
  }

  /** Titre et/ou étape. */
  async update(id: string, patch: UpdateEssayRequest): Promise<Essay> {
    const doc = await this.essayModel
      .findByIdAndUpdate(id, { ...patch, updatedAt: new Date() }, { returnDocument: 'after' })
      .lean();
    if (!doc) throw new NotFoundException(`Essai ${id} introuvable`);
    return essayFromDoc(doc);
  }

  /** Supprime l'essai et ses notes. Idempotent. */
  async remove(id: string): Promise<void> {
    await this.inTransaction(async (session) => {
      await this.essayModel.deleteOne({ _id: id }, { session });
      await this.notes.deleteByEssay(id, session);
      await this.hints.deleteByEssay(id, session);
    });
  }

  /** Copie l'essai (nouveaux IDs partout) et ses notes, cibles remappées. */
  async duplicate(id: string): Promise<Essay> {
    return this.inTransaction(async (session) => {
      const source = essayFromDoc(await this.findDoc(id, session));
      const now = new Date();
      const { essay, idMap } = duplicateEssay(source, {
        id: newId('essay'),
        title: source.title ? `${source.title} (copie)` : '',
        now: now.toISOString(),
        newId,
      });
      await this.essayModel.create([essayToDoc(essay)], { session });
      await this.notes.copyToEssay({
        fromEssayId: id,
        toEssayId: essay.id,
        idMap,
        now,
        session,
      });
      return essay;
    });
  }

  /**
   * Applique un lot d'opérations dans une transaction : l'essai est relu, modifié par la
   * fonction partagée `applyOps`, revalidé puis réécrit ; les notes « save for later » du
   * lot sont créées dans la même transaction.
   */
  async applyOps(id: string, ops: readonly EssayOp[]): Promise<ApplyOpsResult> {
    const notes: Note[] = [];
    for (const op of ops) {
      if (op.type !== 'saveForLater') continue;
      if (op.note.essayId !== id) {
        throw new BadRequestException(`La note ${op.note.id} n'appartient pas à l'essai ${id}`);
      }
      notes.push(op.note);
    }

    return this.inTransaction(async (session) => {
      const current = essayFromDoc(await this.findDoc(id, session));
      const next = applyOps(current, ops, new Date().toISOString());

      const issues = [
        ...checkEssayInvariants(next),
        ...(Essay.safeParse(next).error?.issues.map((i) => i.message) ?? []),
      ];
      if (issues.length > 0) {
        throw new UnprocessableEntityException({ message: 'Lot d’opérations incohérent', issues });
      }

      const doc = essayToDoc(next);
      await this.essayModel.replaceOne({ _id: id }, doc, { session });
      await this.notes.upsertMany(notes, session);
      return { updatedAt: next.updatedAt, wordCount: doc.wordCount };
    });
  }

  /** Export de l'essai enregistré (variantes actives seulement). */
  async export(id: string, format: 'md' | 'docx' | 'pdf'): Promise<ExportedFile> {
    const essay = essayFromDoc(await this.findDoc(id));
    const exportable = exportableFromEssay(essay);
    if (format === 'md') {
      return {
        fileName: exportFileName(essay.title, 'md'),
        contentType: 'text/markdown; charset=utf-8',
        body: Buffer.from(essayToMarkdown(exportable), 'utf8'),
      };
    }
    if (format === 'pdf') {
      return {
        fileName: exportFileName(essay.title, 'pdf'),
        contentType: 'application/pdf',
        body: await essayToPdf(exportable),
      };
    }
    return {
      fileName: exportFileName(essay.title, 'docx'),
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      body: await essayToDocx(exportable),
    };
  }

  private async findDoc(id: string, session?: ClientSession): Promise<EssayDoc> {
    const doc = await this.essayModel
      .findById(id)
      .session(session ?? null)
      .lean();
    if (!doc) throw new NotFoundException(`Essai ${id} introuvable`);
    return doc;
  }

  private async inTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await this.connection.startSession();
    try {
      return await session.withTransaction(() => fn(session));
    } finally {
      await session.endSession();
    }
  }
}
