import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { EssayId, StartReviewRequest, type Review, type User } from '@plume/shared';
import { AuthUser } from '../auth/session.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ReviewsService } from './reviews.service';

@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  /** Lance la relecture d'une section ; la réponse arrive avant la fin (suivre `GET /reviews/:id`). */
  @Post('essays/:id/reviews')
  start(
    @AuthUser() user: User,
    @Param('id', new ZodValidationPipe(EssayId)) essayId: string,
    @Body(new ZodValidationPipe(StartReviewRequest)) body: StartReviewRequest,
  ): Promise<Review> {
    return this.reviews.start(user.id, essayId, body.sectionId);
  }

  /** Fonctions disponibles sur cette instance (le front masque « Relire » si elle est coupée). */
  @Get('features')
  features(): { serverReview: boolean } {
    return { serverReview: this.reviews.enabled };
  }

  @Get('reviews/:id')
  get(
    @AuthUser() user: User,
    @Param('id', new ZodValidationPipe(z.string().regex(/^rv_\w+$/))) id: string,
  ): Review {
    return this.reviews.get(user.id, id);
  }
}
