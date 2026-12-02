import request from 'supertest';
import type { App } from 'supertest/types';
import { Mistake, newId, STARTER_MISTAKES, type UpsertMistakeRequest } from '@plume/shared';
import { createTestApp, type TestApp } from '../testing/test-app';

jest.setTimeout(120_000);

let t: TestApp;
let http: () => ReturnType<typeof request>;

beforeAll(async () => {
  t = await createTestApp();
  http = () => request(t.app.getHttpServer() as App);
});
afterEach(() => t.reset());
afterAll(() => t.close());

const body = (over: Partial<UpsertMistakeRequest> = {}): UpsertMistakeRequest => ({
  category: 'negation',
  example: 'je sais pas',
  correction: 'je ne sais pas',
  rule: 'Chaque « pas » a son « ne ».',
  status: 'active',
  ...over,
});

const list = async () =>
  Mistake.array().parse((await http().get('/api/mistakes').expect(200)).body);

describe('mistakes', () => {
  it('crée puis met à jour une entrée en gardant sa date de création', async () => {
    const id = newId('mistake');
    const created = Mistake.parse(
      (await http().put(`/api/mistakes/${id}`).send(body()).expect(200)).body,
    );
    expect(created).toMatchObject({ id, ownerId: 'me', category: 'negation', status: 'active' });

    await new Promise((r) => setTimeout(r, 10));
    const updated = Mistake.parse(
      (
        await http()
          .put(`/api/mistakes/${id}`)
          .send(body({ status: 'learned', essayId: newId('essay') }))
          .expect(200)
      ).body,
    );
    expect(updated.status).toBe('learned');
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt > created.updatedAt).toBe(true);
    expect(await list()).toEqual([updated]);
  });

  it('liste dans l’ordre d’ajout', async () => {
    const first = newId('mistake');
    const second = newId('mistake');
    await http().put(`/api/mistakes/${first}`).send(body()).expect(200);
    await http()
      .put(`/api/mistakes/${second}`)
      .send(body({ category: 'homophone' }))
      .expect(200);
    expect((await list()).map((m) => m.id)).toEqual([first, second]);
  });

  it('importe le carnet de départ sans écraser une entrée modifiée', async () => {
    const imported = Mistake.array().parse(
      (await http().post('/api/mistakes/starter').expect(200)).body,
    );
    expect(imported.map((m) => m.id)).toEqual(STARTER_MISTAKES.map((m) => m.id));

    const first = STARTER_MISTAKES[0]!;
    await http()
      .put(`/api/mistakes/${first.id}`)
      .send(body({ category: first.category, example: 'modifié', status: 'learned' }))
      .expect(200);
    await http().delete(`/api/mistakes/${STARTER_MISTAKES[1]!.id}`).expect(204);

    // Second import : l'entrée supprimée revient, l'entrée modifiée ne bouge pas
    const again = Mistake.array().parse(
      (await http().post('/api/mistakes/starter').expect(200)).body,
    );
    expect(again).toHaveLength(STARTER_MISTAKES.length);
    expect(again.find((m) => m.id === first.id)).toMatchObject({
      example: 'modifié',
      status: 'learned',
    });
  });

  it('supprime de façon idempotente', async () => {
    const id = newId('mistake');
    await http().put(`/api/mistakes/${id}`).send(body()).expect(200);
    await http().delete(`/api/mistakes/${id}`).expect(204);
    await http().delete(`/api/mistakes/${id}`).expect(204);
    expect(await list()).toEqual([]);
  });

  it('valide les entrées', async () => {
    await http().put('/api/mistakes/pas-un-id').send(body()).expect(400);
    await http()
      .put(`/api/mistakes/${newId('note')}`)
      .send(body())
      .expect(400);
    await http()
      .put(`/api/mistakes/${newId('mistake')}`)
      .send(body({ category: 'style' as never }))
      .expect(400);
    await http()
      .put(`/api/mistakes/${newId('mistake')}`)
      .send(body({ example: '  ' }))
      .expect(400);
  });
});
