import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CreateHintRequest,
  EssayId,
  HintId,
  UpdateHintRequest,
  type Hint,
  type HintView,
  type User,
} from '@plume/shared';
import { AuthUser, ReviewAccess } from '../auth/session.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { HintsService } from './hints.service';

@Controller('hints')
export class HintsController {
  constructor(private readonly hints: HintsService) {}

  /** `GET /hints?essayId=…` */
  @ReviewAccess()
  @Get()
  list(
    @AuthUser() user: User,
    @Query('essayId', new ZodValidationPipe(EssayId)) essayId: string,
  ): Promise<HintView[]> {
    return this.hints.list(user.id, essayId);
  }

  /** Ajout par le serveur MCP pendant une relecture ; 422 si l'indice donne la correction. */
  @ReviewAccess()
  @Post()
  create(
    @AuthUser() user: User,
    @Body(new ZodValidationPipe(CreateHintRequest)) body: CreateHintRequest,
  ): Promise<HintView> {
    return this.hints.create(user.id, body);
  }

  /** Niveau d'aide révélé, ou statut (corrigé, ignoré). */
  @Patch(':id')
  update(
    @AuthUser() user: User,
    @Param('id', new ZodValidationPipe(HintId)) id: string,
    @Body(new ZodValidationPipe(UpdateHintRequest)) body: UpdateHintRequest,
  ): Promise<Hint> {
    return this.hints.update(user.id, id, body);
  }
}
