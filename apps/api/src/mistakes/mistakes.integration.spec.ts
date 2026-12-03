import {
  Mistake,
  newId,
  STARTER_MISTAKES,
  type UpsertMistakeRequest,
  type CurrentUser,
} from '@plume/shared';
import { starterMistakeId } from './mistakes.service';
import { createTestApp, type TestAgent, type TestApp } from '../testing/test-app';

jest.setTimeout(120_000);

let t: TestApp;
let http: () => TestAgent;
let me: CurrentUser;

beforeAll(async () => {
  t = await createTestApp();
});
// Chaque test commence connecté (reset vide aussi les comptes et les sessions)
beforeEach(async () => {
  const session = await t.login();
  http = () => session.agent;
  me = session.user;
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
    expect(created).toMatchObject({ id, ownerId: me.id, category: 'negation', status: 'active' });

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
    // IDs propres au compte, dérivés de ceux du carnet de départ
    const ids = STARTER_MISTAKES.map((m) => starterMistakeId(m.id, me.id));
    expect(imported.map((m) => m.id)).toEqual(ids);

    const first = STARTER_MISTAKES[0]!;
    await http()
      .put(`/api/mistakes/${ids[0]}`)
      .send(body({ category: first.category, example: 'modifié', status: 'learned' }))
      .expect(200);
    await http().delete(`/api/mistakes/${ids[1]}`).expect(204);

    // Second import : l'entrée supprimée revient, l'entrée modifiée ne bouge pas
    const again = Mistake.array().parse(
      (await http().post('/api/mistakes/starter').expect(200)).body,
    );
    expect(again).toHaveLength(STARTER_MISTAKES.length);
    expect(again.find((m) => m.id === ids[0])).toMatchObject({
      example: 'modifié',
      status: 'learned',
    });
  });

  it('chaque compte a son propre carnet, et son propre carnet de départ', async () => {
    await http().post('/api/mistakes/starter').expect(200);
    const mine = newId('mistake');
    await http().put(`/api/mistakes/${mine}`).send(body()).expect(200);

    const other = await t.login('Béa');
    const theirs = Mistake.array().parse((await other.agent.get('/api/mistakes').expect(200)).body);
    expect(theirs).toEqual([]);
    const theirStarter = Mistake.array().parse(
      (await other.agent.post('/api/mistakes/starter').expect(200)).body,
    );
    expect(theirStarter).toHaveLength(STARTER_MISTAKES.length);
    expect(theirStarter.every((m) => m.ownerId === other.user.id)).toBe(true);

    // Ni modifier ni supprimer l'entrée d'un autre compte
    await other.agent
      .put(`/api/mistakes/${mine}`)
      .send(body({ example: 'pirate' }))
      .expect(409);
    await other.agent.delete(`/api/mistakes/${mine}`).expect(204);
    expect((await list()).find((m) => m.id === mine)?.example).toBe('je sais pas');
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
