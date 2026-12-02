import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import type { EssayContent } from '../editor/convert.js';
import { MemoryDraftStore } from './drafts.js';
import { EssaySync } from './essay-sync.svelte.js';
import { activeEssays, replayDrafts } from './replay.js';

const ID = 'es_abcdefgh0001';
const text = (t: string) => [{ text: t, marks: [] as never[] }];
const contentWith = (sentence: string): EssayContent => ({
  sections: [
    {
      id: 'sc_section0001',
      title: '',
      paragraphs: [
        { id: 'pg_paragraph01', sentences: [{ id: 'st_aaaaaaaa0001', runs: text(sentence) }] },
      ],
    },
  ],
});

const ok = { updatedAt: '2026-12-02T10:00:00.000Z', wordCount: 1 };
const offline = () => new ApiError(0, 'API injoignable');

function setup(initial = 'Un.') {
  const store = new MemoryDraftStore();
  let current = contentWith(initial);
  const api = { applyOps: vi.fn().mockResolvedValue(ok) };
  const sync = new EssaySync({
    essayId: ID,
    title: 'Essai',
    api,
    store,
    base: contentWith(initial),
    getContent: () => current,
    listenOnline: false,
  });
  return {
    store,
    api,
    sync,
    edit(sentence: string) {
      current = contentWith(sentence);
      sync.markDirty();
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  activeEssays.clear();
});

describe('EssaySync', () => {
  it('attend une seconde sans frappe avant d’enregistrer', async () => {
    const t = setup();
    t.edit('Un deux.');
    expect(t.sync.status).toBe('dirty');
    await vi.advanceTimersByTimeAsync(900);
    t.edit('Un deux trois.');
    await vi.advanceTimersByTimeAsync(900);
    expect(t.api.applyOps).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(t.api.applyOps).toHaveBeenCalledTimes(1);
    expect(t.api.applyOps.mock.calls[0]![1].ops).toEqual([
      {
        type: 'setParagraph',
        paragraphId: 'pg_paragraph01',
        sentences: [{ id: 'st_aaaaaaaa0001', runs: text('Un deux trois.') }],
      },
    ]);
    expect(t.sync.status).toBe('saved');
    expect(t.sync.lastSavedAt).not.toBeNull();
  });

  it('écrit le brouillon local avant d’appeler l’API, puis le marque confirmé', async () => {
    const t = setup();
    let draftDuringCall: unknown;
    t.api.applyOps.mockImplementation(async () => {
      draftDuringCall = await t.store.get(ID);
      return ok;
    });
    t.edit('Modifié.');
    await t.sync.flush();
    expect(draftDuringCall).toMatchObject({
      base: contentWith('Un.'),
      pending: contentWith('Modifié.'),
    });
    expect(await t.store.get(ID)).toMatchObject({
      base: contentWith('Modifié.'),
      pending: contentWith('Modifié.'),
    });
  });

  it('n’appelle pas l’API si rien n’a changé', async () => {
    const t = setup();
    t.sync.markDirty();
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.api.applyOps).not.toHaveBeenCalled();
    expect(t.sync.status).toBe('saved');
  });

  it('API injoignable : garde le brouillon, passe hors ligne et réessaie avec un délai croissant', async () => {
    const t = setup();
    t.api.applyOps.mockRejectedValue(offline());
    t.edit('Hors ligne.');
    await t.sync.flush();
    expect(t.sync.status).toBe('offline');
    expect(await t.store.get(ID)).toMatchObject({ pending: contentWith('Hors ligne.') });
    expect(t.sync.hasUnsavedChanges).toBe(true);

    await vi.advanceTimersByTimeAsync(1000); // 1er essai
    await vi.advanceTimersByTimeAsync(2000); // 2e essai
    expect(t.api.applyOps).toHaveBeenCalledTimes(3);

    t.api.applyOps.mockResolvedValue(ok);
    await vi.advanceTimersByTimeAsync(4000);
    expect(t.api.applyOps).toHaveBeenCalledTimes(4);
    expect(t.sync.status).toBe('saved');
    expect(t.sync.hasUnsavedChanges).toBe(false);
  });

  it('erreur 4xx : statut erreur, sans nouvel essai automatique', async () => {
    const t = setup();
    t.api.applyOps.mockRejectedValue(new ApiError(422, 'Lot d’opérations incohérent'));
    t.edit('Refusé.');
    await t.sync.flush();
    expect(t.sync.status).toBe('error');
    expect(t.sync.errorMessage).toBe('Lot d’opérations incohérent');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.api.applyOps).toHaveBeenCalledTimes(1);
  });

  it('des frappes pendant un envoi déclenchent un second envoi avec le dernier état', async () => {
    const t = setup();
    let release!: () => void;
    t.api.applyOps.mockImplementationOnce(() => new Promise((r) => (release = () => r(ok))));
    t.edit('Premier.');
    const first = t.sync.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.sync.status).toBe('saving');
    t.edit('Second.');
    const second = t.sync.flush();
    release();
    await Promise.all([first, second]);
    expect(t.api.applyOps).toHaveBeenCalledTimes(2);
    expect(t.api.applyOps.mock.calls[1]![1].ops[0].sentences[0].runs).toEqual(text('Second.'));
    expect(t.sync.status).toBe('saved');
  });

  it('dispose arrête les minuteurs et libère l’essai', async () => {
    const t = setup();
    expect(activeEssays.has(ID)).toBe(true);
    t.edit('Jamais envoyé.');
    t.sync.dispose();
    await vi.advanceTimersByTimeAsync(5000);
    expect(t.api.applyOps).not.toHaveBeenCalled();
    expect(activeEssays.has(ID)).toBe(false);
  });
});

describe('replayDrafts', () => {
  const draft = (essayId: string, base: string, pending: string) => ({
    essayId,
    title: '',
    base: contentWith(base),
    pending: contentWith(pending),
    extraOps: [],
    updatedAt: '2026-12-02T10:00:00.000Z',
  });

  it('envoie les brouillons non synchronisés des essais fermés', async () => {
    const store = new MemoryDraftStore();
    await store.put(draft('es_aaaaaaaa0001', 'Un.', 'Un modifié.'));
    await store.put(draft('es_bbbbbbbb0001', 'Deux.', 'Deux.'));
    await store.put(draft('es_cccccccc0001', 'Trois.', 'Trois ouvert.'));
    activeEssays.add('es_cccccccc0001');
    const api = { applyOps: vi.fn().mockResolvedValue(ok) };

    expect(await replayDrafts(store, api)).toEqual(['es_aaaaaaaa0001']);
    expect(api.applyOps).toHaveBeenCalledTimes(1);
    expect((await store.get('es_aaaaaaaa0001'))!.base).toEqual(contentWith('Un modifié.'));
  });

  it('supprime le brouillon d’un essai supprimé (404) et s’arrête si l’API est injoignable', async () => {
    const store = new MemoryDraftStore();
    await store.put(draft('es_aaaaaaaa0001', 'Un.', 'Un modifié.'));
    await store.put(draft('es_bbbbbbbb0001', 'Deux.', 'Deux modifié.'));
    const api = {
      applyOps: vi
        .fn()
        .mockRejectedValueOnce(new ApiError(404, 'Essai introuvable'))
        .mockRejectedValueOnce(offline()),
    };
    expect(await replayDrafts(store, api)).toEqual([]);
    expect(await store.get('es_aaaaaaaa0001')).toBeUndefined();
    expect(await store.get('es_bbbbbbbb0001')).toBeDefined();
  });
});
