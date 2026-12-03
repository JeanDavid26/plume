import { newId, LEGACY_OWNER_ID, type Note, type NoteOrigin, type NoteTarget } from '@plume/shared';
import { ApiError, type Api } from '../api/client.js';
import { sendChange, type NoteChange, type NoteOutbox } from './outbox.js';

export type NotesStatus = 'loading' | 'ready' | 'offline' | 'error';

const SAVE_DEBOUNCE_MS = 600;
const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 30_000;

const nowIso = () => new Date().toISOString();

/**
 * Notes d'un essai, côté client. Chaque modification est appliquée tout de suite à la liste,
 * écrite dans la file locale (IndexedDB) puis envoyée ; si l'API est injoignable, la file
 * est renvoyée plus tard (délai croissant, retour en ligne). Last write wins.
 */
export class EssayNotes {
  /**
   * `$state.raw` : la liste est toujours remplacée en entier, et des objets simples (pas des
   * proxys réactifs) peuvent être écrits tels quels dans IndexedDB.
   */
  notes = $state.raw<Note[]>([]);
  status = $state<NotesStatus>('loading');
  /** Modifications locales pas encore confirmées par le serveur. */
  pendingCount = $state(0);

  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryDelay = 0;
  private disposed = false;

  constructor(
    private readonly essayId: string,
    private readonly api: Pick<Api, 'listNotes' | 'upsertNote' | 'deleteNote'>,
    private readonly outbox: NoteOutbox,
  ) {}

  /** Notes du serveur, corrigées par les modifications locales en attente. */
  async load(): Promise<void> {
    const pending = (await this.outbox.list()).filter((c) => c.essayId === this.essayId);
    let server: Note[] = [];
    try {
      server = await this.api.listNotes(this.essayId);
      this.status = 'ready';
    } catch (error) {
      this.status = error instanceof ApiError && error.isNetworkError ? 'offline' : 'error';
    }
    const byId = new Map<string, Note>(server.map((n) => [n.id, stripView(n)]));
    for (const change of pending) {
      if (change.op === 'delete') byId.delete(change.noteId);
      else {
        const known = byId.get(change.noteId);
        byId.set(change.noteId, {
          id: change.noteId,
          ownerId: LEGACY_OWNER_ID,
          ...change.note,
          createdAt: known?.createdAt ?? change.queuedAt,
          updatedAt: change.queuedAt,
        });
      }
    }
    this.notes = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    this.pendingCount = pending.length;
    if (pending.length) void this.flushPending();
  }

  /** Crée une note et l'enregistre aussitôt. */
  create(target: NoteTarget, body = '', origin: NoteOrigin = { type: 'manual' }): Note {
    const now = nowIso();
    const note: Note = {
      id: newId('note'),
      ownerId: LEGACY_OWNER_ID,
      essayId: this.essayId,
      target,
      body,
      origin,
      createdAt: now,
      updatedAt: now,
    };
    this.notes = [...this.notes, note];
    void this.queueUpsert(note);
    return note;
  }

  /**
   * Ajoute une note déjà transmise par un autre canal (save for later : elle part avec le
   * lot d'opérations de l'essai, dans la même transaction que le retrait du texte).
   */
  addLocal(note: Note): void {
    if (this.notes.some((n) => n.id === note.id)) return;
    this.notes = [...this.notes, note];
  }

  /** Modifie une note ; l'envoi attend une courte pause de frappe. */
  update(id: string, patch: Partial<Pick<Note, 'body' | 'target'>>): void {
    const note = this.notes.find((n) => n.id === id);
    if (!note) return;
    const next = { ...note, ...patch, updatedAt: nowIso() };
    this.notes = this.notes.map((n) => (n.id === id ? next : n));
    clearTimeout(this.timers.get(id));
    this.timers.set(
      id,
      setTimeout(() => {
        this.timers.delete(id);
        void this.queueUpsert(next);
      }, SAVE_DEBOUNCE_MS),
    );
  }

  remove(id: string): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.notes = this.notes.filter((n) => n.id !== id);
    void this.queue({ noteId: id, essayId: this.essayId, op: 'delete', queuedAt: nowIso() });
  }

  /** Envoie tout de suite les modifications en attente (avant de quitter la page). */
  async flush(): Promise<void> {
    for (const [id, timer] of this.timers) {
      clearTimeout(timer);
      this.timers.delete(id);
      const note = this.notes.find((n) => n.id === id);
      if (note) await this.queueUpsert(note);
    }
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.retryTimer);
    for (const timer of this.timers.values()) clearTimeout(timer);
  }

  private queueUpsert(note: Note) {
    const { essayId, target, body, origin } = note;
    return this.queue({
      noteId: note.id,
      essayId,
      op: 'upsert',
      note: { essayId, target, body, origin },
      queuedAt: note.updatedAt,
    });
  }

  private async queue(change: NoteChange): Promise<void> {
    try {
      await this.outbox.put(change);
    } catch (error) {
      // Écriture locale impossible : on le signale plutôt que de perdre la note en silence
      console.error('Impossible d’enregistrer la note localement', error);
      this.status = 'error';
      return;
    }
    await this.flushPending();
  }

  private async flushPending(): Promise<void> {
    clearTimeout(this.retryTimer);
    const pending = (await this.outbox.list()).filter((c) => c.essayId === this.essayId);
    try {
      for (const change of pending) await sendChange(this.outbox, this.api, change);
      this.retryDelay = 0;
      if (this.status !== 'loading') this.status = 'ready';
    } catch (error) {
      const offline = error instanceof ApiError && error.isNetworkError;
      const retryable = offline || !(error instanceof ApiError) || error.status >= 500;
      this.status = offline ? 'offline' : 'error';
      if (retryable && !this.disposed) {
        this.retryDelay = Math.min(
          RETRY_MAX_MS,
          this.retryDelay ? this.retryDelay * 2 : RETRY_MIN_MS,
        );
        this.retryTimer = setTimeout(() => void this.flushPending(), this.retryDelay);
      }
    } finally {
      this.pendingCount = (await this.outbox.list()).filter(
        (c) => c.essayId === this.essayId,
      ).length;
    }
  }
}

/** Retire le champ calculé `orphan` d'une note renvoyée par l'API. */
function stripView(note: Note & { orphan?: boolean }): Note {
  const { orphan: _orphan, ...rest } = note;
  return rest;
}
