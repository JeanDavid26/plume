import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IdbDraftStore, type DraftRecord } from './drafts.js';

const record = (essayId: string, title: string): DraftRecord => ({
  essayId,
  title,
  base: { sections: [] },
  pending: { sections: [] },
  queuedOps: [],
  queuedBase: { sections: [] },
  updatedAt: '2026-12-02T10:00:00.000Z',
});

describe('IdbDraftStore', () => {
  it('écrit, relit, liste et supprime des brouillons', async () => {
    const store = new IdbDraftStore('plume-test', 'drafts');
    await store.put(record('es_aaaaaaaa0001', 'A'));
    await store.put(record('es_bbbbbbbb0001', 'B'));
    await store.put(record('es_aaaaaaaa0001', 'A2'));
    expect((await store.get('es_aaaaaaaa0001'))?.title).toBe('A2');
    expect((await store.list()).map((r) => r.title).sort()).toEqual(['A2', 'B']);
    await store.delete('es_aaaaaaaa0001');
    expect(await store.get('es_aaaaaaaa0001')).toBeUndefined();
  });
});
