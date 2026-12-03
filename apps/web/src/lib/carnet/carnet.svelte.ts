import { newId, LEGACY_OWNER_ID, type Mistake, type UpsertMistakeRequest } from '@plume/shared';
import type { Api } from '../api/client.js';
import { describeError } from '../essays/essay-list.svelte.js';

type CarnetApi = Pick<
  Api,
  'upsertMistake' | 'deleteMistake' | 'importStarterMistakes' | 'listMistakes'
>;

/** Champs saisis dans le formulaire d'une entrée. */
export type MistakeInput = Omit<UpsertMistakeRequest, 'status'>;

/**
 * État du carnet d'erreurs. Les modifications sont optimistes : la liste change tout de
 * suite et revient en arrière si l'API refuse.
 */
export class Carnet {
  mistakes = $state.raw<Mistake[]>([]);
  error = $state<string | null>(null);
  busy = $state(false);

  readonly active = $derived(this.mistakes.filter((m) => m.status === 'active'));
  readonly learned = $derived(this.mistakes.filter((m) => m.status === 'learned'));

  constructor(
    private readonly api: CarnetApi,
    initial: Mistake[] = [],
  ) {
    this.mistakes = initial;
  }

  dismissError() {
    this.error = null;
  }

  /** Nouvelle entrée, à surveiller. */
  async add(input: MistakeInput): Promise<void> {
    const now = new Date().toISOString();
    const mistake: Mistake = {
      id: newId('mistake'),
      ownerId: LEGACY_OWNER_ID,
      ...input,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    await this.save(mistake, [...this.mistakes, mistake]);
  }

  async edit(id: string, input: MistakeInput): Promise<void> {
    const current = this.mistakes.find((m) => m.id === id);
    if (current) await this.save({ ...current, ...input });
  }

  /** Acquise : elle ne revient plus ; ou de nouveau à surveiller. */
  async setStatus(id: string, status: Mistake['status']): Promise<void> {
    const current = this.mistakes.find((m) => m.id === id);
    if (current && current.status !== status) await this.save({ ...current, status });
  }

  async remove(id: string): Promise<void> {
    const before = this.mistakes;
    this.mistakes = before.filter((m) => m.id !== id);
    const ok = await this.run(() => this.api.deleteMistake(id));
    if (ok === null) this.mistakes = before;
  }

  /** Ajoute les erreurs du carnet de départ qui manquent. */
  async importStarter(): Promise<void> {
    const list = await this.run(() => this.api.importStarterMistakes());
    if (list) this.mistakes = list;
  }

  private async save(mistake: Mistake, optimistic?: Mistake[]): Promise<void> {
    const before = this.mistakes;
    this.mistakes = optimistic ?? before.map((m) => (m.id === mistake.id ? mistake : m));
    const { id, category, example, correction, rule, status, essayId } = mistake;
    const saved = await this.run(() =>
      this.api.upsertMistake(id, { category, example, correction, rule, status, essayId }),
    );
    if (saved) this.mistakes = this.mistakes.map((m) => (m.id === saved.id ? saved : m));
    else this.mistakes = before;
  }

  private async run<T>(fn: () => Promise<T>): Promise<T | null> {
    this.busy = true;
    this.error = null;
    try {
      // Une réponse vide (204) compte comme un succès : seul null signale un échec
      return (await fn()) ?? (true as T);
    } catch (error) {
      this.error = describeError(error);
      return null;
    } finally {
      this.busy = false;
    }
  }
}
