import { Body, Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { ListNotesQuery, NoteId, UpsertNoteRequest, type NoteView, type User } from '@plume/shared';
import { AuthUser } from '../auth/session.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { NotesService } from './notes.service';

const noteIdPipe = new ZodValidationPipe(NoteId);

@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  /** `GET /notes?essayId=…[&kind=…][&targetId=…]` */
  @Get()
  list(
    @AuthUser() user: User,
    @Query(new ZodValidationPipe(ListNotesQuery)) query: ListNotesQuery,
  ): Promise<NoteView[]> {
    return this.notes.list(user.id, query);
  }

  /** Création ou mise à jour idempotente (ID généré par le client). */
  @Put(':id')
  upsert(
    @AuthUser() user: User,
    @Param('id', noteIdPipe) id: string,
    @Body(new ZodValidationPipe(UpsertNoteRequest)) body: UpsertNoteRequest,
  ): Promise<NoteView> {
    return this.notes.upsert(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@AuthUser() user: User, @Param('id', noteIdPipe) id: string): Promise<void> {
    return this.notes.remove(user.id, id);
  }
}
