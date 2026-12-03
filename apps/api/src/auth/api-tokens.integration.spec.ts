import request from 'supertest';
import type { App } from 'supertest/types';
import { ApiToken, CreatedApiToken, Essay } from '@plume/shared';
import { createTestApp, type TestAgent, type TestApp } from '../testing/test-app';

jest.setTimeout(120_000);

let t: TestApp;
let ada: TestAgent;
let bea: TestAgent;

const anonymous = () => request(t.app.getHttpServer() as App);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
afterEach(() => t.reset());
beforeEach(async () => {
  ada = (await t.login('Ada')).agent;
  bea = (await t.login('Béa')).agent;
});

async function createToken(agent: TestAgent, name = 'Portable'): Promise<CreatedApiToken> {
  return CreatedApiToken.parse((await agent.post('/api/tokens').send({ name }).expect(201)).body);
}

describe('jetons personnels', () => {
  it('crée un jeton montré une seule fois, puis le liste sans sa valeur', async () => {
    const created = await createToken(ada);
    expect(created.token).toMatch(/^plume_/);
    expect(created.hint).toBe(created.token.slice(0, 12));

    const listed = ApiToken.array().parse((await ada.get('/api/tokens').expect(200)).body);
    const { token: _token, ...expected } = created;
    expect(listed).toEqual([expected]);
    expect(JSON.stringify(listed)).not.toContain(created.token);

    // Rien d'autre que l'empreinte en base
    const stored = await t.connection.collection('api_tokens').findOne({});
    expect(JSON.stringify(stored)).not.toContain(created.token);
  });

  it('refuse un nom vide', async () => {
    await ada.post('/api/tokens').send({ name: '  ' }).expect(400);
  });

  it('ouvre les routes de relecture sur tous les essais de son propriétaire', async () => {
    const one = Essay.parse((await ada.post('/api/essays').send({ title: 'Un' })).body);
    const two = Essay.parse((await ada.post('/api/essays').send({ title: 'Deux' })).body);
    const { token } = await createToken(ada);

    for (const essay of [one, two]) {
      await anonymous().get(`/api/essays/${essay.id}`).set(bearer(token)).expect(200);
      await anonymous().get(`/api/hints?essayId=${essay.id}`).set(bearer(token)).expect(200);
    }
    await anonymous().get('/api/mistakes').set(bearer(token)).expect(200);

    const [listed] = ApiToken.array().parse((await ada.get('/api/tokens')).body);
    expect(listed!.lastUsedAt).not.toBeNull();
  });

  it('jamais les essais d’un autre compte', async () => {
    const theirs = Essay.parse((await bea.post('/api/essays').send({ title: 'À Béa' })).body);
    const { token } = await createToken(ada);
    await anonymous().get(`/api/essays/${theirs.id}`).set(bearer(token)).expect(404);
    await anonymous().get(`/api/hints?essayId=${theirs.id}`).set(bearer(token)).expect(404);
  });

  it('ni modifier le texte, ni supprimer, ni gérer les jetons, ni la session', async () => {
    const essay = Essay.parse((await ada.post('/api/essays').send({})).body);
    const { token } = await createToken(ada);
    const as = () => bearer(token);

    await anonymous()
      .post(`/api/essays/${essay.id}/ops`)
      .set(as())
      .send({ ops: [{ type: 'setTitle', title: 'Réécrit' }] })
      .expect(403);
    await anonymous().patch(`/api/essays/${essay.id}`).set(as()).send({ title: 'x' }).expect(403);
    await anonymous().delete(`/api/essays/${essay.id}`).set(as()).expect(403);
    await anonymous().post('/api/essays').set(as()).send({}).expect(403);
    await anonymous().get('/api/essays').set(as()).expect(403);
    await anonymous().get('/api/tokens').set(as()).expect(403);
    await anonymous().post('/api/tokens').set(as()).send({ name: 'autre' }).expect(403);
    await anonymous().get('/api/auth/me').set(as()).expect(403);
  });

  it('un jeton révoqué ne marche plus ; un autre compte ne peut pas le révoquer', async () => {
    const essay = Essay.parse((await ada.post('/api/essays').send({})).body);
    const created = await createToken(ada);

    await bea.delete(`/api/tokens/${created.id}`).expect(204);
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer(created.token)).expect(200);
    expect((await bea.get('/api/tokens').expect(200)).body).toEqual([]);

    await ada.delete(`/api/tokens/${created.id}`).expect(204);
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer(created.token)).expect(401);
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer('plume_inventé123456')).expect(401);
    expect((await ada.get('/api/tokens').expect(200)).body).toEqual([]);
  });
});
