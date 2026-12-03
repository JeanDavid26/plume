import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { MistakeId, UpsertMistakeRequest, type Mistake, type User } from '@plume/shared';
import { AuthUser, ReviewAccess } from '../auth/session.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { MistakesService } from './mistakes.service';

const mistakeIdPipe = new ZodValidationPipe(MistakeId);

@Controller('mistakes')
export class MistakesController {
  constructor(private readonly mistakes: MistakesService) {}

  /** Aussi lu par le serveur MCP d'une relecture. */
  @ReviewAccess()
  @Get()
  list(@AuthUser() user: User): Promise<Mistake[]> {
    return this.mistakes.list(user.id);
  }

  /** Ajoute le carnet de départ (entrées manquantes seulement) et renvoie le carnet. */
  @Post('starter')
  @HttpCode(200)
  importStarter(@AuthUser() user: User): Promise<Mistake[]> {
    return this.mistakes.importStarter(user.id);
  }

  /** Création ou mise à jour idempotente (ID généré par le client). */
  @Put(':id')
  upsert(
    @AuthUser() user: User,
    @Param('id', mistakeIdPipe) id: string,
    @Body(new ZodValidationPipe(UpsertMistakeRequest)) body: UpsertMistakeRequest,
  ): Promise<Mistake> {
    return this.mistakes.upsert(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@AuthUser() user: User, @Param('id', mistakeIdPipe) id: string): Promise<void> {
    return this.mistakes.remove(user.id, id);
  }
}
