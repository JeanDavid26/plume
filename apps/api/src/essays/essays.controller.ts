import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  ApplyOpsRequest,
  CreateEssayRequest,
  EssayId,
  UpdateEssayRequest,
  type Essay,
  type EssaySummary,
} from '@plume/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EssaysService, type ApplyOpsResult } from './essays.service';

const essayIdPipe = new ZodValidationPipe(EssayId);

@Controller('essays')
export class EssaysController {
  constructor(private readonly essays: EssaysService) {}

  @Get()
  list(): Promise<EssaySummary[]> {
    return this.essays.list();
  }

  /** 201 si l'essai est créé, 200 si l'ID fourni existait déjà. */
  @Post()
  async create(
    @Body(new ZodValidationPipe(CreateEssayRequest)) body: CreateEssayRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Essay> {
    const { essay, created } = await this.essays.create(body);
    res.status(created ? 201 : 200);
    return essay;
  }

  @Get(':id')
  get(@Param('id', essayIdPipe) id: string): Promise<Essay> {
    return this.essays.get(id);
  }

  @Patch(':id')
  rename(
    @Param('id', essayIdPipe) id: string,
    @Body(new ZodValidationPipe(UpdateEssayRequest)) body: UpdateEssayRequest,
  ): Promise<Essay> {
    return this.essays.rename(id, body.title);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', essayIdPipe) id: string): Promise<void> {
    return this.essays.remove(id);
  }

  @Post(':id/duplicate')
  duplicate(@Param('id', essayIdPipe) id: string): Promise<Essay> {
    return this.essays.duplicate(id);
  }

  @Post(':id/ops')
  @HttpCode(200)
  applyOps(
    @Param('id', essayIdPipe) id: string,
    @Body(new ZodValidationPipe(ApplyOpsRequest)) body: ApplyOpsRequest,
  ): Promise<ApplyOpsResult> {
    return this.essays.applyOps(id, body.ops);
  }
}
