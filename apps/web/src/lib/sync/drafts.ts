import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval';
import type { EssayOp, Sentence } from '@plume/shared';
import type { EssayContent } from '../editor/convert.js';
import { diffContent } from './diff.js';
import { currentUserId } from '../auth/user-id.js';

/** Variantes connues de chaque phrase (ID de phrase → variante active et historique). */
export type VariantSets = Record<string, Pick<Sentence, 'activeVariantId' | 'variants'>>;

/**
 * Brouillon local d'un essai.
 *
 * - `base` : dernier état du contenu confirmé par le serveur ;
 * - `queuedOps` : opérations explicites (variantes…), dans l'ordre où elles ont eu lieu ;
 * - `queuedBase` : état du contenu une fois `queuedOps` appliquées ;
 * - `pending` : état local du contenu.
 *
 * À envoyer : `queuedOps` puis `diff(queuedBase, pending)` (voir `pendingOps`).
 */
export interface DraftRecord {
  essayId: string;
  title: string;
  base: EssayContent;
  queuedOps: EssayOp[];
  queuedBase: EssayContent;
  pending: EssayContent;
  /** Variantes des phrases, pour pouvoir ouvrir l'essai hors ligne. */
  variants?: VariantSets;
  updatedAt: string;
}

/** Opérations qui restent à envoyer pour ce brouillon. */
export function pendingOps(draft: DraftRecord): EssayOp[] {
  return [
    ...(draft.queuedOps ?? []),
    ...diffContent(draft.queuedBase ?? draft.base, draft.pending),
  ];
}

export interface DraftStore {
  get(essayId: string): Promise<DraftRecord | undefined>;
  put(record: DraftRecord): Promise<void>;
  delete(essayId: string): Promise<void>;
  list(): Promise<DraftRecord[]>;
}

export class IdbDraftStore implements DraftStore {
  private readonly store: UseStore;

  constructor(dbName = 'plume', storeName = 'drafts') {
    this.store = createStore(dbName, storeName);
  }

  get(essayId: string) {
    return get<DraftRecord>(essayId, this.store);
  }

  put(record: DraftRecord) {
    // $state.snapshot / structuredClone : IndexedDB refuse les proxys réactifs
    return set(record.essayId, structuredClone(record), this.store);
  }

  delete(essayId: string) {
    return del(essayId, this.store);
  }

  async list() {
    return (await entries<string, DraftRecord>(this.store)).map(([, record]) => record);
  }
}

export class MemoryDraftStore implements DraftStore {
  readonly records = new Map<string, DraftRecord>();

  async get(essayId: string) {
    const r = this.records.get(essayId);
    return r && structuredClone(r);
  }

  async put(record: DraftRecord) {
    this.records.set(record.essayId, structuredClone(record));
  }

  async delete(essayId: string) {
    this.records.delete(essayId);
  }

  async list() {
    return [...this.records.values()].map((r) => structuredClone(r));
  }
}

let shared: { userId: string; store: DraftStore } | undefined;

/**
 * Magasin de brouillons de l'utilisateur connecté (IndexedDB, une base par compte) : deux
 * comptes sur le même navigateur ne voient pas les brouillons l'un de l'autre.
 */
export function draftStore(userId = currentUserId()): DraftStore {
  if (shared?.userId !== userId) shared = { userId, store: new IdbDraftStore(`plume-${userId}`) };
  return shared.store;
}

/** Base des brouillons d'avant l'authentification (reprise par le premier compte connecté). */
export function legacyDraftStore(): DraftStore {
  return new IdbDraftStore('plume');
}
