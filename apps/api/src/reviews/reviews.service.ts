import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { newId, sentenceText, type EssayStage, type Review } from '@plume/shared';
import { essayFromDoc } from '../essays/essay.mapper';
import { ESSAY_MODEL, type EssayDoc } from '../essays/essay.schema';
import { ReviewTokens } from '../auth/review-tokens';
import { HintsService } from '../hints/hints.service';

/** Lance une relecture et rend la main quand elle est finie (les indices passent par l'API). */
export type ReviewRunner = (job: {
  essayId: string;
  sectionId: string;
  stage: EssayStage;
  /** Jeton du serveur MCP : agit pour l'auteur, limité à cet essai et à la durée de la relecture. */
  apiToken: string;
}) => Promise<void>;
export const REVIEW_RUNNER = Symbol('REVIEW_RUNNER');
/** Durée maximale d'une relecture (le jeton expire un peu après). */
export const REVIEW_TIMEOUT_MS = Symbol('REVIEW_TIMEOUT_MS');
/** Relecture côté serveur (bouton « Relire ») activée ? */
export const SERVER_REVIEW_ENABLED = Symbol('SERVER_REVIEW_ENABLED');

/**
 * Relectures en cours ou récentes, gardées en mémoire : c'est un suivi de tâche, pas une
 * donnée (les indices, eux, sont enregistrés). Une seule relecture à la fois par essai.
 */
@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);
  private readonly reviews = new Map<string, Review & { ownerId: string }>();

  constructor(
    @InjectModel(ESSAY_MODEL) private readonly essayModel: Model<EssayDoc>,
    private readonly hints: HintsService,
    private readonly tokens: ReviewTokens,
    @Inject(REVIEW_RUNNER) private readonly runner: ReviewRunner,
    @Inject(REVIEW_TIMEOUT_MS) private readonly timeoutMs: number,
    @Inject(SERVER_REVIEW_ENABLED) readonly enabled: boolean,
  ) {}

  async start(ownerId: string, essayId: string, sectionId: string): Promise<Review> {
    if (!this.enabled) {
      throw new ForbiddenException(
        'Relecture côté serveur désactivée : branche ton Claude Code depuis « Accès Claude ».',
      );
    }
    const doc = await this.essayModel.findOne({ _id: essayId, ownerId }).lean();
    if (!doc) throw new NotFoundException(`Essai ${essayId} introuvable`);
    const essay = essayFromDoc(doc);
    const section = essay.sections.find((s) => s.id === sectionId);
    if (!section) throw new NotFoundException(`Section ${sectionId} introuvable`);
    const hasText = section.paragraphs.some((p) => p.sentences.some((s) => sentenceText(s).trim()));
    if (!hasText) throw new UnprocessableEntityException('Cette section est vide : rien à relire.');
    if ([...this.reviews.values()].some((r) => r.essayId === essayId && r.status === 'running')) {
      throw new ConflictException('Une relecture de cet essai est déjà en cours.');
    }

    const startedAt = new Date();
    const review: Review & { ownerId: string } = {
      ownerId,
      id: newId('hint').replace(/^hn_/, 'rv_'),
      essayId,
      sectionId,
      status: 'running',
      hintCount: 0,
      startedAt: startedAt.toISOString(),
    };
    this.reviews.set(review.id, review);
    void this.run(review, essay.stage, startedAt);
    return publicReview(review);
  }

  get(ownerId: string, id: string): Review {
    const review = this.reviews.get(id);
    if (!review || review.ownerId !== ownerId) {
      throw new NotFoundException(`Relecture ${id} introuvable`);
    }
    return publicReview(review);
  }

  private async run(
    review: Review & { ownerId: string },
    stage: EssayStage,
    startedAt: Date,
  ): Promise<void> {
    let next: Review & { ownerId: string };
    const apiToken = this.tokens.issue(
      { userId: review.ownerId, essayId: review.essayId, sectionId: review.sectionId },
      this.timeoutMs + 60_000,
    );
    try {
      await this.runner({ essayId: review.essayId, sectionId: review.sectionId, stage, apiToken });
      next = { ...review, status: 'done' };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Relecture ${review.id} : ${message}`);
      next = { ...review, status: 'failed', error: message };
    } finally {
      this.tokens.revoke(apiToken);
    }
    next.hintCount = await this.hints.countSince(review.essayId, startedAt);
    next.finishedAt = new Date().toISOString();
    this.reviews.set(review.id, next);
  }
}

function publicReview({ ownerId: _ownerId, ...review }: Review & { ownerId: string }): Review {
  return review;
}
