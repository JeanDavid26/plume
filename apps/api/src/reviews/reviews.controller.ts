import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { EssayId, StartReviewRequest, type Review } from '@plume/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ReviewsService } from './reviews.service';

@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  /** Lance la relecture d'une section ; la réponse arrive avant la fin (suivre `GET /reviews/:id`). */
  @Post('essays/:id/reviews')
  start(
    @Param('id', new ZodValidationPipe(EssayId)) essayId: string,
    @Body(new ZodValidationPipe(StartReviewRequest)) body: StartReviewRequest,
  ): Promise<Review> {
    return this.reviews.start(essayId, body.sectionId);
  }

  @Get('reviews/:id')
  get(@Param('id', new ZodValidationPipe(z.string().regex(/^rv_\w+$/))) id: string): Review {
    return this.reviews.get(id);
  }
}
