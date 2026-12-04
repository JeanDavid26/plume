import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HintView, Review } from '@plume/shared';
import { ApiError } from '../api/client.js';
import { EssayHints } from './essay-hints.svelte.js';

const ESSAY = 'es_aaaaaaaa0001';
const now = '2026-12-02T10:00:00.000Z';

const hint = (id: string, over: Partial<HintView> = {}): HintView => ({
  id,
  ownerId: 'me',
  essayId: ESSAY,
  sentenceId: 'st_aaaaaaaa0001',
  category: 'negation',
  quote: 'je sais pas',
  question: 'Que manque-t-il ?',
  explanation: 'Une négation a deux mots.',
  level: 1,
  status: 'open',
  orphan: false,
  createdAt: now,
  updatedAt: now,
  ...over,
});

const review = (status: Review['status'], over: Partial<Review> = {}): Review => ({
  id: 'rv_aaaaaaaa0001',
  essayId: ESSAY,
  sectionId: 'sc_aaaaaaaa0001',
  status,
  hintCount: 0,
  startedAt: now,
  ...over,
});

function setup() {
  const api = {
    listHints: vi.fn().mockResolvedValue([]),
    updateHint: vi.fn().mockResolvedValue({}),
    startReview: vi.fn(),
    getReview: vi.fn(),
  };
  return { api, hints: new EssayHints(ESSAY, api, 10) };
}

afterEach(() => vi.useRealTimers());

describe('EssayHints', () => {
  it('ne garde à traiter que les indices ouverts dont la phrase existe', async () => {
    const { api, hints } = setup();
    api.listHints.mockResolvedValue([
      hint('hn_open00000001'),
      hint('hn_fixed0000001', { status: 'fixed' }),
      hint('hn_orphan000001', { orphan: true }),
    ]);
    await hints.load();
    expect(hints.open.map((h) => h.id)).toEqual(['hn_open00000001']);
  });

  it('actualise les indices (ajoutés depuis Claude Code), sauf pendant une relecture', async () => {
    const { api, hints } = setup();
    await hints.load();
    api.listHints.mockResolvedValue([hint('hn_extern000001')]);
    await hints.refresh();
    expect(hints.open.map((h) => h.id)).toEqual(['hn_extern000001']);

    api.startReview.mockResolvedValue(review('running'));
    await hints.startReview('sc_aaaaaaaa0001');
    api.listHints.mockClear();
    await hints.refresh();
    expect(api.listHints).not.toHaveBeenCalled();
    hints.dispose();
  });

  it('suit la relecture jusqu’au bout, puis recharge les indices', async () => {
    vi.useFakeTimers();
    const { api, hints } = setup();
    api.startReview.mockResolvedValue(review('running'));
    api.getReview
      .mockResolvedValueOnce(review('running'))
      .mockResolvedValueOnce(review('done', { hintCount: 1 }));
    await hints.startReview('sc_aaaaaaaa0001');
    expect(hints.reviewing).toBe(true);

    api.listHints.mockResolvedValue([hint('hn_new000000001')]);
    await vi.advanceTimersByTimeAsync(10);
    expect(hints.reviewing).toBe(true);
    await vi.advanceTimersByTimeAsync(10);
    expect(hints.reviewing).toBe(false);
    expect(hints.open.map((h) => h.id)).toEqual(['hn_new000000001']);
  });

  it('affiche l’erreur d’une relecture qui échoue', async () => {
    vi.useFakeTimers();
    const { api, hints } = setup();
    api.startReview.mockResolvedValue(review('running'));
    api.getReview.mockResolvedValue(review('failed', { error: 'Claude Code introuvable' }));
    await hints.startReview('sc_aaaaaaaa0001');
    await vi.advanceTimersByTimeAsync(10);
    expect(hints.error).toBe('Claude Code introuvable');
  });

  it('révèle le niveau suivant, jusqu’à 3', async () => {
    const { api, hints } = setup();
    api.listHints.mockResolvedValue([hint('hn_aaaaaaaa0001', { level: 2 })]);
    await hints.load();
    await hints.reveal('hn_aaaaaaaa0001');
    expect(api.updateHint).toHaveBeenCalledWith('hn_aaaaaaaa0001', { level: 3 });
    await hints.reveal('hn_aaaaaaaa0001');
    expect(api.updateHint).toHaveBeenCalledTimes(1);
  });

  it('marque corrigé de façon optimiste, et revient en arrière si l’API refuse', async () => {
    const { api, hints } = setup();
    api.listHints.mockResolvedValue([hint('hn_aaaaaaaa0001')]);
    await hints.load();
    api.updateHint.mockRejectedValue(new ApiError(0, 'API injoignable'));
    await hints.setStatus('hn_aaaaaaaa0001', 'fixed');
    expect(hints.open).toHaveLength(1);
    expect(hints.error).toMatch(/API injoignable/);
  });
});
