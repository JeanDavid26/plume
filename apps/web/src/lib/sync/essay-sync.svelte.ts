import type { EssayOp } from '@plume/shared';
import { ApiError, type Api } from '../api/client.js';
import type { EssayContent } from '../editor/convert.js';
import { chunkOps, diffContent } from './diff.js';
import type { DraftStore, VariantSets } from './drafts.js';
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
  /** Opérations explicites restées en attente (brouillon local), et l'état qui en résulte. */
  queuedOps?: EssayOp[];
  queuedBase?: EssayContent;
  /** Lit le contenu courant de l'éditeur (segmentation comprise). */
  getContent: () => EssayContent;
  /** Variantes connues, gardées dans le brouillon pour l'ouverture hors ligne. */
  getVariants?: () => VariantSets;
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
 *
 * Les opérations qui ne se déduisent pas du texte (variantes) passent par `recordOps` :
 * elles sont placées dans une file, après la différence du contenu au moment où elles ont
 * eu lieu. L'ordre réel est ainsi conservé (texte d'avant, choix d'une variante, texte
 * d'après) et le serveur rejoue exactement ce qui s'est passé.
 */
export class EssaySync {
  status = $state<SaveStatus>('saved');
  errorMessage = $state<string | null>(null);
  /** Date ISO de la dernière sauvegarde confirmée. */
  lastSavedAt = $state<string | null>(null);

  /** Dernier état confirmé par le serveur. */
  private base: EssayContent;
  /** Opérations explicites à envoyer, dans l'ordre. */
  private queued: EssayOp[];
  /** État du contenu une fois `queued` appliquées. */
  private queuedBase: EssayContent;
  /** État local. */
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
    this.queued = [...(options.queuedOps ?? [])];
    this.queuedBase = options.queuedBase ?? options.base;
    this.pending = this.queuedBase;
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

  /**
   * Enregistre des opérations explicites (variantes) à l'endroit où elles ont lieu, AVANT la
   * modification de l'éditeur qu'elles entraînent éventuellement : le contenu courant est
   * d'abord figé dans la file, puis les opérations y sont ajoutées.
   */
  recordOps(ops: EssayOp[]): void {
    if (this.disposed || ops.length === 0) return;
    const now = this.options.getContent();
    const before = diffContent(this.queuedBase, now);
    for (const op of [...before, ...ops]) this.enqueue(op);
    this.queuedBase = now;
    this.pending = now;
    void this.persist();
    this.markDirty();
  }

  /** Titre de l'essai modifié dans l'éditeur : envoyé avec le reste, gardé dans le brouillon. */
  setTitle(title: string): void {
    if (this.options.title === title) return;
    this.options.title = title;
    this.recordOps([{ type: 'setTitle', title }]);
  }

  /** Ajoute une opération à la file, en fusionnant les modifications successives d'une variante. */
  private enqueue(op: EssayOp): void {
    const last = this.queued.at(-1);
    // Frappes successives dans le titre : seule la dernière compte
    if (op.type === 'setTitle' && last?.type === 'setTitle') {
      this.queued[this.queued.length - 1] = op;
      return;
    }
    if (op.type === 'updateVariant' && last) {
      if (last.type === 'updateVariant' && last.variantId === op.variantId) {
        this.queued[this.queued.length - 1] = op;
        return;
      }
      if (last.type === 'addVariant' && last.variant.id === op.variantId) {
        this.queued[this.queued.length - 1] = {
          ...last,
          variant: { ...last.variant, runs: op.runs },
        };
        return;
      }
    }
    this.queued.push(op);
  }

  /** Vrai si des modifications locales n'ont pas encore été confirmées par le serveur. */
  get hasUnsavedChanges(): boolean {
    return (
      this.debounceTimer !== undefined ||
      this.queued.length > 0 ||
      diffContent(this.queuedBase, this.pending).length > 0
    );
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
      queuedOps: this.queued,
      queuedBase: this.queuedBase,
      pending: this.pending,
      variants: this.options.getVariants?.(),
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
        const queuedCount = this.queued.length;
        const ops = [...this.queued, ...diffContent(this.queuedBase, target)];
        if (ops.length > 0) {
          this.status = 'saving';
          for (const chunk of chunkOps(ops)) {
            await this.options.api.applyOps(this.options.essayId, { ops: chunk });
          }
          // Les opérations ajoutées pendant l'envoi restent en file pour le tour suivant
          this.queued = this.queued.slice(queuedCount);
          this.base = target;
          if (this.queued.length === 0) this.queuedBase = target;
          else this.again = true;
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
    const retryable = !(error instanceof ApiError) || error.isRetryable;
    this.status = offline ? 'offline' : 'error';
    this.errorMessage = error instanceof Error ? error.message : String(error);
    if (!retryable || this.disposed) return;
    this.retryDelay = Math.min(RETRY_MAX_MS, this.retryDelay ? this.retryDelay * 2 : RETRY_MIN_MS);
    this.retryTimer = setTimeout(() => void this.send(), this.retryDelay);
  }
}
