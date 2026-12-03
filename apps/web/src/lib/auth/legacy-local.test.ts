import { describe, expect, it } from 'vitest';
import { MemoryNoteOutbox, replayNoteOutbox, type NoteChange } from '../notes/outbox.js';
import { MemoryDraftStore, type DraftRecord } from '../sync/drafts.js';
import { replayDrafts } from '../sync/replay.js';
import { ApiError } from '../api/client.js';
import { adoptLegacyLocalData } from './legacy-local.js';

const content = { title: '', sections: [] } as unknown as DraftRecord['base'];
const draft = (essayId: string, title = 'x'): DraftRecord => ({
  essayId,
  title,
  base: content,
  queuedOps: [{ type: 'setTitle', title }],
  queuedBase: content,
  pending: content,
  updatedAt: '2026-12-01T10:00:00.000Z',
});
const change = (noteId: string): NoteChange => ({
  noteId,
  essayId: 'es_a',
  op: 'delete',
  queuedAt: '2026-12-01T10:00:00.000Z',
});

describe('adoptLegacyLocalData', () => {
  it('reprend brouillons et notes d’avant l’authentification, sans écraser ceux du compte', async () => {
    const from = { drafts: new MemoryDraftStore(), notes: new MemoryNoteOutbox() };
    const to = { drafts: new MemoryDraftStore(), notes: new MemoryNoteOutbox() };
    await from.drafts.put(draft('es_a', 'ancien'));
    await from.drafts.put(draft('es_b', 'ancien'));
    await to.drafts.put(draft('es_b', 'récent'));
    await from.notes.put(change('nt_1'));

    expect(await adoptLegacyLocalData(from, to)).toBe(2);
    expect((await to.drafts.get('es_a'))?.title).toBe('ancien');
    expect((await to.drafts.get('es_b'))?.title).toBe('récent');
    expect(await to.notes.get('nt_1')).toBeTruthy();
    expect(await from.drafts.list()).toEqual([]);
    expect(await from.notes.list()).toEqual([]);
  });
});

describe('session expirée pendant un rejeu', () => {
  const unauthorized = async () => {
    throw new ApiError(401, 'Connexion requise');
  };

  it('les brouillons restent en attente', async () => {
    const store = new MemoryDraftStore();
    await store.put(draft('es_a'));
    expect(await replayDrafts(store, { applyOps: unauthorized })).toEqual([]);
    expect(await store.get('es_a')).toBeTruthy();
  });

  it('les notes restent en attente', async () => {
    const outbox = new MemoryNoteOutbox();
    await outbox.put(change('nt_1'));
    await replayNoteOutbox(outbox, { upsertNote: unauthorized, deleteNote: unauthorized });
    expect(await outbox.get('nt_1')).toBeTruthy();
  });
});
