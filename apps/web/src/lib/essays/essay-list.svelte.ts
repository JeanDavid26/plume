import type { Essay, EssayStage, EssaySummary } from '@plume/shared';
import { toEssaySummary } from '@plume/shared';
import { ApiError, type Api } from '../api/client.js';

type ListApi = Pick<Api, 'createEssay' | 'updateEssay' | 'duplicateEssay' | 'deleteEssay'>;

export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.isNetworkError
      ? 'API injoignable : vérifie que le serveur tourne (pnpm dev).'
      : error.message;
  }
  return 'Une erreur inattendue est survenue.';
}

const byUpdatedAtDesc = (a: EssaySummary, b: EssaySummary) =>
  b.updatedAt.localeCompare(a.updatedAt);

/**
 * État de la liste des essais. Le renommage et la suppression sont optimistes :
 * la liste change tout de suite et revient en arrière si l'API refuse.
 */
export class EssayList {
  essays = $state<EssaySummary[]>([]);
  error = $state<string | null>(null);
  /** Vrai pendant un appel à l’API (création, duplication…). */
  busy = $state(false);

  constructor(
    private readonly api: ListApi,
    initial: EssaySummary[] = [],
  ) {
    this.essays = [...initial].sort(byUpdatedAtDesc);
  }

  dismissError() {
    this.error = null;
  }

  /** Crée un essai vide et le renvoie (pour y naviguer), ou null en cas d'erreur. */
  async create(): Promise<Essay | null> {
    return this.run(async () => {
      const essay = await this.api.createEssay({});
      this.upsert(toEssaySummary(essay));
      return essay;
    });
  }

  async rename(id: string, title: string): Promise<void> {
    const before = this.essays;
    const trimmed = title.trim();
    if (before.find((e) => e.id === id)?.title === trimmed) return;
    this.essays = before.map((e) => (e.id === id ? { ...e, title: trimmed } : e));
    const essay = await this.run(() => this.api.updateEssay(id, { title: trimmed }));
    if (essay) this.upsert(toEssaySummary(essay));
    else this.essays = before;
  }

  /** Étape de la méthode où en est l'essai. */
  async setStage(id: string, stage: EssayStage): Promise<void> {
    const before = this.essays;
    if (before.find((e) => e.id === id)?.stage === stage) return;
    this.essays = before.map((e) => (e.id === id ? { ...e, stage } : e));
    const essay = await this.run(() => this.api.updateEssay(id, { stage }));
    if (essay) this.upsert(toEssaySummary(essay));
    else this.essays = before;
  }

  async duplicate(id: string): Promise<void> {
    await this.run(async () => {
      this.upsert(toEssaySummary(await this.api.duplicateEssay(id)));
    });
  }

  /** Renvoie vrai si l'essai a bien été supprimé côté serveur. */
  async remove(id: string): Promise<boolean> {
    const before = this.essays;
    this.essays = before.filter((e) => e.id !== id);
    const ok = await this.run(async () => {
      await this.api.deleteEssay(id);
      return true;
    });
    if (!ok) this.essays = before;
    return ok === true;
  }

  private upsert(summary: EssaySummary) {
    this.essays = [summary, ...this.essays.filter((e) => e.id !== summary.id)].sort(
      byUpdatedAtDesc,
    );
  }

  private async run<T>(fn: () => Promise<T>): Promise<T | null> {
    this.busy = true;
    this.error = null;
    try {
      return await fn();
    } catch (error) {
      this.error = describeError(error);
      return null;
    } finally {
      this.busy = false;
    }
  }
}
