import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import {
  ApplyOpsRequest,
  CreateEssayRequest,
  EssayId,
  UpdateEssayRequest,
  type Essay,
  type EssaySummary,
  type User,
} from '@plume/shared';
import { AuthUser, ReviewAccess } from '../auth/session.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EssaysService, type ApplyOpsResult } from './essays.service';

const essayIdPipe = new ZodValidationPipe(EssayId);
const exportFormatPipe = new ZodValidationPipe(z.enum(['md', 'docx', 'pdf']));

@Controller('essays')
export class EssaysController {
  constructor(private readonly essays: EssaysService) {}

  @Get()
  list(@AuthUser() user: User): Promise<EssaySummary[]> {
    return this.essays.list(user.id);
  }

  /** 201 si l'essai est créé, 200 si l'ID fourni existait déjà. */
  @Post()
  async create(
    @AuthUser() user: User,
    @Body(new ZodValidationPipe(CreateEssayRequest)) body: CreateEssayRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Essay> {
    const { essay, created } = await this.essays.create(user.id, body);
    res.status(created ? 201 : 200);
    return essay;
  }

  /** Aussi lu par le serveur MCP d'une relecture. */
  @ReviewAccess()
  @Get(':id')
  get(@AuthUser() user: User, @Param('id', essayIdPipe) id: string): Promise<Essay> {
    return this.essays.get(user.id, id);
  }

  @Patch(':id')
  update(
    @AuthUser() user: User,
    @Param('id', essayIdPipe) id: string,
    @Body(new ZodValidationPipe(UpdateEssayRequest)) body: UpdateEssayRequest,
  ): Promise<Essay> {
    return this.essays.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@AuthUser() user: User, @Param('id', essayIdPipe) id: string): Promise<void> {
    return this.essays.remove(user.id, id);
  }

  @Post(':id/duplicate')
  duplicate(@AuthUser() user: User, @Param('id', essayIdPipe) id: string): Promise<Essay> {
    return this.essays.duplicate(user.id, id);
  }

  /** `GET /essays/:id/export?format=md|docx|pdf` : téléchargement (variantes actives). */
  @Get(':id/export')
  async export(
    @AuthUser() user: User,
    @Param('id', essayIdPipe) id: string,
    @Query('format', exportFormatPipe) format: 'md' | 'docx' | 'pdf',
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.essays.export(user.id, id, format);
    // Nom déjà normalisé en ASCII, répété en UTF-8 pour les navigateurs qui le gèrent
    res
      .status(200)
      .setHeader('Content-Type', file.contentType)
      .setHeader(
        'Content-Disposition',
        `attachment; filename="${file.fileName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      )
      .send(file.body);
  }

  @Post(':id/ops')
  @HttpCode(200)
  applyOps(
    @AuthUser() user: User,
    @Param('id', essayIdPipe) id: string,
    @Body(new ZodValidationPipe(ApplyOpsRequest)) body: ApplyOpsRequest,
  ): Promise<ApplyOpsResult> {
    return this.essays.applyOps(user.id, id, body.ops);
  }
}
