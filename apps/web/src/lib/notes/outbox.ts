import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval';
import type { UpsertNoteRequest } from '@plume/shared';
import { ApiError, type Api } from '../api/client.js';

/** Modification de note pas encore confirmée par le serveur (la dernière l'emporte). */
export type NoteChange =
  | { noteId: string; essayId: string; op: 'upsert'; note: UpsertNoteRequest; queuedAt: string }
  | { noteId: string; essayId: string; op: 'delete'; queuedAt: string };

export interface NoteOutbox {
  get(noteId: string): Promise<NoteChange | undefined>;
  put(change: NoteChange): Promise<void>;
  delete(noteId: string): Promise<void>;
  list(): Promise<NoteChange[]>;
}

export class IdbNoteOutbox implements NoteOutbox {
  private readonly store: UseStore;

  // Base distincte de celle des brouillons : idb-keyval ne crée qu'un magasin par base
  constructor(dbName = 'plume-notes', storeName = 'outbox') {
    this.store = createStore(dbName, storeName);
  }

  get(noteId: string) {
    return get<NoteChange>(noteId, this.store);
  }
  put(change: NoteChange) {
    return set(change.noteId, structuredClone(change), this.store);
  }
  delete(noteId: string) {
    return del(noteId, this.store);
  }
  async list() {
    return (await entries<string, NoteChange>(this.store)).map(([, c]) => c);
  }
}

export class MemoryNoteOutbox implements NoteOutbox {
  readonly changes = new Map<string, NoteChange>();
  async get(noteId: string) {
    const c = this.changes.get(noteId);
    return c && structuredClone(c);
  }
  async put(change: NoteChange) {
    this.changes.set(change.noteId, structuredClone(change));
  }
  async delete(noteId: string) {
    this.changes.delete(noteId);
  }
  async list() {
    return [...this.changes.values()].map((c) => structuredClone(c));
  }
}

let shared: NoteOutbox | undefined;
export function noteOutbox(): NoteOutbox {
  shared ??= new IdbNoteOutbox();
  return shared;
}

type NotesApi = Pick<Api, 'upsertNote' | 'deleteNote'>;

/**
 * Envoie une modification en attente. Elle n'est retirée de la file que si elle n'a pas été
 * remplacée entre-temps par une modification plus récente de la même note.
 */
export async function sendChange(
  outbox: NoteOutbox,
  api: NotesApi,
  change: NoteChange,
): Promise<void> {
  if (change.op === 'upsert') await api.upsertNote(change.noteId, change.note);
  else await api.deleteNote(change.noteId);
  const current = await outbox.get(change.noteId);
  if (current?.queuedAt === change.queuedAt) await outbox.delete(change.noteId);
}

/** Rejoue toute la file (démarrage, retour en ligne). S'arrête si l'API est injoignable. */
export async function replayNoteOutbox(outbox: NoteOutbox, api: NotesApi): Promise<number> {
  let sent = 0;
  for (const change of await outbox.list()) {
    try {
      await sendChange(outbox, api, change);
      sent++;
    } catch (error) {
      if (error instanceof ApiError && error.isNetworkError) break;
      // Refus définitif (essai supprimé, note invalide) : la modification est abandonnée
      if (error instanceof ApiError && error.status < 500) await outbox.delete(change.noteId);
    }
  }
  return sent;
}
