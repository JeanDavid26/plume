import type { HintLevel, HintStatus, HintView, Review } from '@plume/shared';
import type { Api } from '../api/client.js';
import { describeError } from '../essays/essay-list.svelte.js';

type HintsApi = Pick<Api, 'listHints' | 'updateHint' | 'startReview' | 'getReview'>;

const POLL_MS = 1500;

/**
 * Indices d'un essai et relecture en cours. La relecture tourne côté API (Claude Code) : le
 * client la suit, puis recharge les indices. Niveau et statut changent de façon optimiste.
 */
export class EssayHints {
  hints = $state.raw<HintView[]>([]);
  review = $state.raw<Review | null>(null);
  error = $state<string | null>(null);

  /** Indices à traiter : ouverts et dont la phrase existe encore. */
  readonly open = $derived(this.hints.filter((h) => h.status === 'open' && !h.orphan));
  readonly reviewing = $derived(this.review?.status === 'running');

  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  constructor(
    private readonly essayId: string,
    private readonly api: HintsApi,
    private readonly pollMs = POLL_MS,
  ) {}

  async load(): Promise<void> {
    try {
      this.hints = await this.api.listHints(this.essayId);
    } catch (error) {
      this.error = describeError(error);
    }
  }

  /**
   * Recharge les indices : ceux qu'un Claude branché par jeton personnel ajoute depuis un
   * autre outil. Pas pendant une relecture (elle recharge à la fin).
   */
  async refresh(): Promise<void> {
    if (this.reviewing || this.disposed) return;
    await this.load();
  }

  /** Lance la relecture d'une section, puis la suit jusqu'au bout. */
  async startReview(sectionId: string): Promise<void> {
    if (this.reviewing) return;
    this.error = null;
    try {
      this.review = await this.api.startReview(this.essayId, sectionId);
      this.poll();
    } catch (error) {
      this.error = describeError(error);
    }
  }

  async reveal(id: string): Promise<void> {
    const hint = this.hints.find((h) => h.id === id);
    if (!hint || hint.level === 3) return;
    await this.patch(id, { level: (hint.level + 1) as HintLevel });
  }

  async setStatus(id: string, status: HintStatus): Promise<void> {
    await this.patch(id, { status });
  }

  dismissError() {
    this.error = null;
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
  }

  private poll() {
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      if (this.disposed || !this.review) return;
      try {
        this.review = await this.api.getReview(this.review.id);
      } catch (error) {
        this.error = describeError(error);
        this.review = null;
        return;
      }
      if (this.review.status === 'running') this.poll();
      else {
        if (this.review.status === 'failed')
          this.error = this.review.error ?? 'Relecture impossible.';
        await this.load();
      }
    }, this.pollMs);
  }

  private async patch(id: string, change: { level?: HintLevel; status?: HintStatus }) {
    const before = this.hints;
    this.hints = before.map((h) => (h.id === id ? { ...h, ...change } : h));
    try {
      await this.api.updateHint(id, change);
    } catch (error) {
      this.hints = before;
      this.error = describeError(error);
    }
  }
}
