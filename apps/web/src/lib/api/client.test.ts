import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApi } from './client.js';

const summary = {
  id: 'es_abcdefgh1234',
  title: 'Essai',
  stage: 'outline',
  wordCount: 3,
  createdAt: '2026-12-02T10:00:00.000Z',
  updatedAt: '2026-12-02T10:05:00.000Z',
};

function fetchReturning(status: number, body?: unknown) {
  return vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));
}

describe('createApi', () => {
  it('appelle /api avec la bonne méthode et valide la réponse', async () => {
    const fetchFn = fetchReturning(200, [summary]);
    const list = await createApi(fetchFn).listEssays();
    expect(list).toEqual([summary]);
    expect(fetchFn).toHaveBeenCalledWith('/api/essays', {
      method: 'GET',
      headers: undefined,
      body: undefined,
    });
  });

  it('envoie le corps en JSON', async () => {
    const essay = {
      id: summary.id,
      ownerId: 'me',
      title: 'Nouveau',
      stage: 'cadrage',
      sections: [{ id: 'sc_abcdefgh1234', title: '', paragraphs: [] }],
      createdAt: summary.createdAt,
      updatedAt: summary.updatedAt,
    };
    const fetchFn = fetchReturning(200, essay);
    expect(await createApi(fetchFn).updateEssay(summary.id, { title: 'Nouveau' })).toEqual(essay);
    expect(fetchFn).toHaveBeenCalledWith(`/api/essays/${summary.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Nouveau' }),
    });
  });

  it('accepte une réponse 204 sans corps', async () => {
    await expect(createApi(fetchReturning(204)).deleteEssay(summary.id)).resolves.toBeUndefined();
  });

  it('transforme une erreur HTTP en ApiError avec le message de l’API', async () => {
    const error = await createApi(fetchReturning(404, { message: 'Essai introuvable' }))
      .getEssay(summary.id)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      message: 'Essai introuvable',
      isNetworkError: false,
    });
  });

  it('signale une erreur réseau avec le statut 0', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await createApi(fetchFn)
      .listEssays()
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 0, isNetworkError: true });
  });

  it('rejette une réponse qui ne respecte pas le schéma', async () => {
    await expect(createApi(fetchReturning(200, [{ id: 'nope' }])).listEssays()).rejects.toThrow();
  });
});
