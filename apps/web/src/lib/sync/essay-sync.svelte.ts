import { ApiError, type Api } from '../api/client.js';
import type { EssayContent } from '../editor/convert.js';
import { chunkOps, diffContent } from './diff.js';
import type { DraftStore } from './drafts.js';
import { activeEssays, nowIso } from './replay.js';

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'offline' | 'error';

export const SAVE_DEBOUNCE_MS = 1000;
const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 30_000;

export interface EssaySyncOptions {
  essayId: string;
  title: string;
  api: Pick<Api, 'applyOps'>;
  store: DraftStore;
  /** Dernier état confirmé par le serveur. */
  base: EssayContent;
  /** Lit le contenu courant de l'éditeur (segmentation comprise). */
  getContent: () => EssayContent;
  debounceMs?: number;
  /** Écoute de l'événement `online` du navigateur (désactivable en test). */
  listenOnline?: boolean;
}

/**
 * Sauvegarde automatique d'un essai.
 *
 * Chaque modification relance un minuteur ; à son terme, le contenu est écrit dans le
 * brouillon local (IndexedDB) puis la différence avec le dernier état confirmé est envoyée
 * à l'API. Si l'API est injoignable, le brouillon garde tout et l'envoi est retenté
 * (délai croissant, et dès que le navigateur repasse en ligne). Last write wins.
 */
export class EssaySync {
  status = $state<SaveStatus>('saved');
  errorMessage = $state<string | null>(null);
  /** Date ISO de la dernière sauvegarde confirmée. */
  lastSavedAt = $state<string | null>(null);

  private base: EssayContent;
  private pending: EssayContent;
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryDelay = 0;
  private inFlight: Promise<void> | null = null;
  private again = false;
  private disposed = false;
  private readonly onOnline = () => void this.flush();

  constructor(private readonly options: EssaySyncOptions) {
    this.base = options.base;
    this.pending = options.base;
    activeEssays.add(options.essayId);
    if (options.listenOnline !== false && typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnline);
    }
  }

  /** Le contenu a changé : (re)lance le minuteur de sauvegarde. */
  markDirty(): void {
    if (this.disposed) return;
    if (this.status !== 'saving') this.status = 'dirty';
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(
      () => void this.flush(),
      this.options.debounceMs ?? SAVE_DEBOUNCE_MS,
    );
  }

  /** Enregistre tout de suite (localement puis sur le serveur). */
  async flush(): Promise<void> {
    clearTimeout(this.debounceTimer);
    this.debounceTimer = undefined;
    if (!this.disposed) this.pending = this.options.getContent();
    await this.persist();
    await this.send();
  }

  /** Vrai si des modifications locales n'ont pas encore été confirmées par le serveur. */
  get hasUnsavedChanges(): boolean {
    return this.debounceTimer !== undefined || diffContent(this.base, this.pending).length > 0;
  }

  /** Arrête minuteurs et écouteurs. Un envoi déjà en cours se termine normalement. */
  dispose(): void {
    this.disposed = true;
    clearTimeout(this.debounceTimer);
    clearTimeout(this.retryTimer);
    activeEssays.delete(this.options.essayId);
    if (typeof window !== 'undefined') window.removeEventListener('online', this.onOnline);
  }

  private persist(): Promise<void> {
    return this.options.store.put({
      essayId: this.options.essayId,
      title: this.options.title,
      base: this.base,
      pending: this.pending,
      extraOps: [],
      updatedAt: nowIso(),
    });
  }

  private async send(): Promise<void> {
    if (this.inFlight) {
      this.again = true;
      return this.inFlight;
    }
    this.inFlight = this.sendLoop().finally(() => (this.inFlight = null));
    return this.inFlight;
  }

  private async sendLoop(): Promise<void> {
    clearTimeout(this.retryTimer);
    try {
      do {
        this.again = false;
        const target = this.pending;
        const ops = diffContent(this.base, target);
        if (ops.length > 0) {
          this.status = 'saving';
          for (const chunk of chunkOps(ops)) {
            await this.options.api.applyOps(this.options.essayId, { ops: chunk });
          }
          this.base = target;
          await this.persist();
          this.lastSavedAt = nowIso();
        }
      } while (this.again);
      this.retryDelay = 0;
      this.errorMessage = null;
      this.status = this.debounceTimer ? 'dirty' : 'saved';
    } catch (error) {
      this.handleFailure(error);
    }
  }

  private handleFailure(error: unknown): void {
    const offline = error instanceof ApiError && error.isNetworkError;
    const retryable = offline || !(error instanceof ApiError) || error.status >= 500;
    this.status = offline ? 'offline' : 'error';
    this.errorMessage = error instanceof Error ? error.message : String(error);
    if (!retryable || this.disposed) return;
    this.retryDelay = Math.min(RETRY_MAX_MS, this.retryDelay ? this.retryDelay * 2 : RETRY_MIN_MS);
    this.retryTimer = setTimeout(() => void this.send(), this.retryDelay);
  }
}
