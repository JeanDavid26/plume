import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { loadConfig } from '../config';
import { ESSAY_MODEL, EssaySchema } from '../essays/essay.schema';
import { HintsModule } from '../hints/hints.module';
import { runClaude } from './claude-runner';
import { reviewPrompt } from './review-prompt';
import { ReviewsController } from './reviews.controller';
import { REVIEW_RUNNER, ReviewsService, type ReviewRunner } from './reviews.service';

/** Relecture par Claude Code, avec le serveur MCP de Plume limité à la section relue. */
const claudeRunner: ReviewRunner = ({ essayId, sectionId, stage }) => {
  const { port, review } = loadConfig();
  return runClaude({
    claudeBin: review.claudeBin,
    model: review.model,
    timeoutMs: review.timeoutMs,
    prompt: reviewPrompt(stage),
    mcpEnv: {
      PLUME_API_URL: review.apiUrl ?? `http://127.0.0.1:${port}/api`,
      PLUME_ESSAY_ID: essayId,
      PLUME_SECTION_ID: sectionId,
    },
  });
};

@Module({
  imports: [MongooseModule.forFeature([{ name: ESSAY_MODEL, schema: EssaySchema }]), HintsModule],
  controllers: [ReviewsController],
  providers: [ReviewsService, { provide: REVIEW_RUNNER, useValue: claudeRunner }],
})
export class ReviewsModule {}
