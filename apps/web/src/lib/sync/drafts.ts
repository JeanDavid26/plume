import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval';
import type { EssayOp } from '@plume/shared';
import type { EssayContent } from '../editor/convert.js';

/**
 * Brouillon local d'un essai : le dernier état confirmé par le serveur (`base`) et l'état
 * local (`pending`). Tant qu'ils diffèrent, des modifications restent à envoyer.
 */
export interface DraftRecord {
  essayId: string;
  title: string;
  base: EssayContent;
  pending: EssayContent;
  /** Opérations explicites à envoyer après le diff (variantes, save for later…). */
  extraOps: EssayOp[];
  updatedAt: string;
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

let shared: DraftStore | undefined;

/** Magasin de brouillons de l'application (IndexedDB). */
export function draftStore(): DraftStore {
  shared ??= new IdbDraftStore();
  return shared;
}
