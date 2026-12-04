import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { loadConfig } from '../config';
import { ESSAY_MODEL, EssaySchema } from '../essays/essay.schema';
import { HintsModule } from '../hints/hints.module';
import { runClaude } from './claude-runner';
import { reviewPrompt } from './review-prompt';
import { ReviewsController } from './reviews.controller';
import {
  REVIEW_RUNNER,
  REVIEW_TIMEOUT_MS,
  SERVER_REVIEW_ENABLED,
  ReviewsService,
  type ReviewRunner,
} from './reviews.service';

/** Relecture par Claude Code, avec le serveur MCP de Plume (jeton limité à la section relue). */
const claudeRunner: ReviewRunner = ({ stage, apiToken }) => {
  const { port, review } = loadConfig();
  return runClaude({
    claudeBin: review.claudeBin,
    model: review.model,
    timeoutMs: review.timeoutMs,
    prompt: reviewPrompt(stage),
    mcp: { url: `${review.apiUrl ?? `http://127.0.0.1:${port}/api`}/mcp`, token: apiToken },
  });
};

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ESSAY_MODEL, schema: EssaySchema }]),
    HintsModule,
    AuthModule,
  ],
  controllers: [ReviewsController],
  providers: [
    ReviewsService,
    { provide: REVIEW_RUNNER, useValue: claudeRunner },
    { provide: REVIEW_TIMEOUT_MS, useFactory: () => loadConfig().review.timeoutMs },
    { provide: SERVER_REVIEW_ENABLED, useFactory: () => loadConfig().review.enabled },
  ],
})
export class ReviewsModule {}
