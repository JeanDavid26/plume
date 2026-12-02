import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CreateHintRequest,
  EssayId,
  HintId,
  UpdateHintRequest,
  type Hint,
  type HintView,
} from '@plume/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { HintsService } from './hints.service';

@Controller('hints')
export class HintsController {
  constructor(private readonly hints: HintsService) {}

  /** `GET /hints?essayId=…` */
  @Get()
  list(@Query('essayId', new ZodValidationPipe(EssayId)) essayId: string): Promise<HintView[]> {
    return this.hints.list(essayId);
  }

  /** Ajout par le serveur MCP pendant une relecture ; 422 si l'indice donne la correction. */
  @Post()
  create(
    @Body(new ZodValidationPipe(CreateHintRequest)) body: CreateHintRequest,
  ): Promise<HintView> {
    return this.hints.create(body);
  }

  /** Niveau d'aide révélé, ou statut (corrigé, ignoré). */
  @Patch(':id')
  update(
    @Param('id', new ZodValidationPipe(HintId)) id: string,
    @Body(new ZodValidationPipe(UpdateHintRequest)) body: UpdateHintRequest,
  ): Promise<Hint> {
    return this.hints.update(id, body);
  }
}
