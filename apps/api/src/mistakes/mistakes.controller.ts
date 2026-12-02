import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { MistakeId, UpsertMistakeRequest, type Mistake } from '@plume/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { MistakesService } from './mistakes.service';

const mistakeIdPipe = new ZodValidationPipe(MistakeId);

@Controller('mistakes')
export class MistakesController {
  constructor(private readonly mistakes: MistakesService) {}

  @Get()
  list(): Promise<Mistake[]> {
    return this.mistakes.list();
  }

  /** Ajoute le carnet de départ (entrées manquantes seulement) et renvoie le carnet. */
  @Post('starter')
  @HttpCode(200)
  importStarter(): Promise<Mistake[]> {
    return this.mistakes.importStarter();
  }

  /** Création ou mise à jour idempotente (ID généré par le client). */
  @Put(':id')
  upsert(
    @Param('id', mistakeIdPipe) id: string,
    @Body(new ZodValidationPipe(UpsertMistakeRequest)) body: UpsertMistakeRequest,
  ): Promise<Mistake> {
    return this.mistakes.upsert(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', mistakeIdPipe) id: string): Promise<void> {
    return this.mistakes.remove(id);
  }
}
