import { describe, expect, it, vi } from 'vitest';
import type { Mistake } from '@plume/shared';
import { ApiError } from '../api/client.js';
import { Carnet } from './carnet.svelte.js';

const mistake = (id: string, over: Partial<Mistake> = {}): Mistake => ({
  id,
  ownerId: 'me',
  category: 'negation',
  example: 'je sais pas',
  correction: 'je ne sais pas',
  rule: '',
  status: 'active',
  createdAt: '2026-12-02T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
  ...over,
});

const A = mistake('er_aaaaaaaa0001');
const B = mistake('er_bbbbbbbb0001', { status: 'learned', category: 'homophone' });

function setup() {
  const api = {
    listMistakes: vi.fn(),
    upsertMistake: vi.fn(),
    deleteMistake: vi.fn(),
    importStarterMistakes: vi.fn(),
  };
  return { api, carnet: new Carnet(api, [A, B]) };
}

const offline = new ApiError(0, 'API injoignable');

describe('Carnet', () => {
  it('sépare les erreurs à surveiller et les acquises', () => {
    const { carnet } = setup();
    expect(carnet.active.map((m) => m.id)).toEqual([A.id]);
    expect(carnet.learned.map((m) => m.id)).toEqual([B.id]);
  });

  it('ajoute une erreur à surveiller, avec un ID généré côté client', async () => {
    const { api, carnet } = setup();
    api.upsertMistake.mockImplementation((id: string, body: object) =>
      Promise.resolve(mistake(id, body)),
    );
    await carnet.add({ category: 'conjugaison', example: 'fait moi', correction: '', rule: '' });
    const [id, body] = api.upsertMistake.mock.calls[0]!;
    expect(id).toMatch(/^er_/);
    expect(body).toMatchObject({ category: 'conjugaison', example: 'fait moi', status: 'active' });
    expect(carnet.active.map((m) => m.example)).toEqual(['je sais pas', 'fait moi']);
  });

  it('passe une erreur en « acquise » de façon optimiste', async () => {
    const { api, carnet } = setup();
    let resolve!: (m: Mistake) => void;
    api.upsertMistake.mockReturnValue(new Promise((r) => (resolve = r)));
    const pending = carnet.setStatus(A.id, 'learned');
    expect(carnet.learned.map((m) => m.id)).toEqual([A.id, B.id]);
    resolve(mistake(A.id, { status: 'learned' }));
    await pending;
    expect(carnet.active).toEqual([]);
  });

  it('revient en arrière si l’API refuse', async () => {
    const { api, carnet } = setup();
    api.upsertMistake.mockRejectedValue(offline);
    await carnet.edit(A.id, { ...A, example: 'modifié' });
    expect(carnet.mistakes.find((m) => m.id === A.id)?.example).toBe('je sais pas');
    expect(carnet.error).toMatch(/API injoignable/);

    api.deleteMistake.mockRejectedValue(offline);
    await carnet.remove(B.id);
    expect(carnet.mistakes.map((m) => m.id)).toEqual([A.id, B.id]);
  });

  it('supprime une erreur', async () => {
    const { api, carnet } = setup();
    api.deleteMistake.mockResolvedValue(undefined);
    await carnet.remove(A.id);
    expect(carnet.mistakes.map((m) => m.id)).toEqual([B.id]);
    expect(carnet.error).toBeNull();
  });

  it('importe le carnet de départ', async () => {
    const { api, carnet } = setup();
    const starter = [mistake('er_starter000001')];
    api.importStarterMistakes.mockResolvedValue(starter);
    await carnet.importStarter();
    expect(carnet.mistakes).toEqual(starter);
  });
});
