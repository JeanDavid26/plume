import { describe, expect, it, vi } from 'vitest';
import type { Essay, EssaySummary } from '@plume/shared';
import { ApiError } from '../api/client.js';
import { EssayList } from './essay-list.svelte.js';

const summary = (id: string, updatedAt: string, title = id): EssaySummary => ({
  id,
  title,
  stage: 'cadrage',
  wordCount: 0,
  createdAt: updatedAt,
  updatedAt,
});

const essay = (id: string, updatedAt: string, title = ''): Essay => ({
  id,
  ownerId: 'me',
  title,
  stage: 'cadrage',
  sections: [{ id: 'sc_abcdefgh1234', title: '', paragraphs: [] }],
  createdAt: updatedAt,
  updatedAt,
});

const A = summary('es_aaaaaaaa0001', '2026-12-01T10:00:00.000Z', 'A');
const B = summary('es_bbbbbbbb0001', '2026-12-02T10:00:00.000Z', 'B');

function setup() {
  const api = {
    createEssay: vi.fn(),
    updateEssay: vi.fn(),
    duplicateEssay: vi.fn(),
    deleteEssay: vi.fn(),
  };
  return { api, list: new EssayList(api, [A, B]) };
}

const offline = new ApiError(0, 'API injoignable');

describe('EssayList', () => {
  it('trie les essais du plus récent au plus ancien', () => {
    expect(setup().list.essays.map((e) => e.id)).toEqual([B.id, A.id]);
  });

  it('crée un essai, l’ajoute en tête et le renvoie', async () => {
    const { api, list } = setup();
    const created = essay('es_cccccccc0001', '2026-12-02T11:00:00.000Z');
    api.createEssay.mockResolvedValue(created);
    expect(await list.create()).toEqual(created);
    expect(list.essays.map((e) => e.id)).toEqual([created.id, B.id, A.id]);
  });

  it('renomme de façon optimiste puis applique la réponse', async () => {
    const { api, list } = setup();
    let resolve!: (e: Essay) => void;
    api.updateEssay.mockReturnValue(new Promise((r) => (resolve = r)));
    const pending = list.rename(A.id, '  Nouveau titre  ');
    expect(list.essays.find((e) => e.id === A.id)?.title).toBe('Nouveau titre');
    expect(api.updateEssay).toHaveBeenCalledWith(A.id, { title: 'Nouveau titre' });
    resolve(essay(A.id, '2026-12-02T12:00:00.000Z', 'Nouveau titre'));
    await pending;
    expect(list.essays[0]).toMatchObject({ id: A.id, title: 'Nouveau titre' });
  });

  it('n’appelle pas l’API si le titre ne change pas', async () => {
    const { api, list } = setup();
    await list.rename(A.id, 'A ');
    expect(api.updateEssay).not.toHaveBeenCalled();
  });

  it('annule le renommage et affiche l’erreur si l’API échoue', async () => {
    const { api, list } = setup();
    api.updateEssay.mockRejectedValue(offline);
    await list.rename(A.id, 'Raté');
    expect(list.essays.find((e) => e.id === A.id)?.title).toBe('A');
    expect(list.error).toMatch(/API injoignable/);
    list.dismissError();
    expect(list.error).toBeNull();
  });

  it('duplique un essai', async () => {
    const { api, list } = setup();
    api.duplicateEssay.mockResolvedValue(
      essay('es_copy00000001', '2026-12-02T13:00:00.000Z', 'B (copie)'),
    );
    await list.duplicate(B.id);
    expect(list.essays.map((e) => e.title)).toEqual(['B (copie)', 'B', 'A']);
  });

  it('supprime de façon optimiste et restaure si l’API échoue', async () => {
    const { api, list } = setup();
    api.deleteEssay.mockResolvedValue(undefined);
    await list.remove(A.id);
    expect(list.essays.map((e) => e.id)).toEqual([B.id]);

    api.deleteEssay.mockRejectedValue(new ApiError(500, 'Erreur 500'));
    await list.remove(B.id);
    expect(list.essays.map((e) => e.id)).toEqual([B.id]);
    expect(list.error).toBe('Erreur 500');
  });

  it('expose busy pendant un appel', async () => {
    const { api, list } = setup();
    let resolve!: (e: Essay) => void;
    api.duplicateEssay.mockReturnValue(new Promise((r) => (resolve = r)));
    const pending = list.duplicate(A.id);
    expect(list.busy).toBe(true);
    resolve(essay('es_copy00000001', '2026-12-02T13:00:00.000Z'));
    await pending;
    expect(list.busy).toBe(false);
  });

  it('change l’étape de façon optimiste, et revient en arrière si l’API refuse', async () => {
    const { api, list } = setup();
    api.updateEssay.mockResolvedValue({
      ...essay(A.id, '2026-12-02T12:00:00.000Z', 'A'),
      stage: 'rewrite',
    });
    await list.setStage(A.id, 'rewrite');
    expect(api.updateEssay).toHaveBeenCalledWith(A.id, { stage: 'rewrite' });
    expect(list.essays.find((e) => e.id === A.id)?.stage).toBe('rewrite');

    api.updateEssay.mockRejectedValue(offline);
    await list.setStage(B.id, 'done');
    expect(list.essays.find((e) => e.id === B.id)?.stage).toBe('cadrage');
    expect(list.error).toMatch(/API injoignable/);
  });
});
