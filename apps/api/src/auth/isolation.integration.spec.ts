import request from 'supertest';
import type { App } from 'supertest/types';
import { Essay, newId, type Note } from '@plume/shared';
import { createTestApp, type TestAgent, type TestApp } from '../testing/test-app';
import { ReviewTokens } from './review-tokens';

jest.setTimeout(120_000);

let t: TestApp;
let ada: TestAgent;
let bea: TestAgent;
let adaId: string;
let essay: Essay;

const anonymous = () => request(t.app.getHttpServer() as App);

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
afterEach(() => t.reset());

// Ada a un essai avec une phrase, une note et un indice ; Béa est connectée à côté
beforeEach(async () => {
  const a = await t.login('Ada');
  ada = a.agent;
  adaId = a.user.id;
  bea = (await t.login('Béa')).agent;
  essay = Essay.parse((await ada.post('/api/essays').send({ title: 'À Ada' })).body);
  await ada
    .post(`/api/essays/${essay.id}/ops`)
    .send({
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0]!.paragraphs[0]!.id,
          sentences: [
            { id: 'st_isolation0001', runs: [{ text: 'Je sais pas quoi dire.', marks: [] }] },
          ],
        },
      ],
    })
    .expect(200);
});

const noteBody = (essayId: string) => ({
  essayId,
  target: { kind: 'essay', id: essayId },
  body: 'note',
  origin: { type: 'manual' },
});

describe('sans session', () => {
  it('toutes les routes répondent 401, sauf la santé et la connexion', async () => {
    await anonymous().get('/api/health').expect(200);
    await anonymous().get('/api/auth/providers').expect(200);
    await anonymous().get('/api/essays').expect(401);
    await anonymous().get(`/api/essays/${essay.id}`).expect(401);
    await anonymous().post('/api/essays').send({}).expect(401);
    await anonymous().get(`/api/notes?essayId=${essay.id}`).expect(401);
    await anonymous().get('/api/mistakes').expect(401);
    await anonymous().get(`/api/hints?essayId=${essay.id}`).expect(401);
    await anonymous().get('/api/auth/me').expect(401);
  });
});

describe('entre deux comptes', () => {
  it('Béa ne voit pas les essais d’Ada et ne peut rien en faire', async () => {
    expect((await bea.get('/api/essays').expect(200)).body).toEqual([]);
    await bea.get(`/api/essays/${essay.id}`).expect(404);
    await bea.patch(`/api/essays/${essay.id}`).send({ title: 'Volé' }).expect(404);
    await bea.post(`/api/essays/${essay.id}/duplicate`).expect(404);
    await bea.get(`/api/essays/${essay.id}/export?format=md`).expect(404);
    await bea
      .post(`/api/essays/${essay.id}/ops`)
      .send({ ops: [{ type: 'setTitle', title: 'Volé' }] })
      .expect(404);
    await bea
      .post(`/api/essays/${essay.id}/reviews`)
      .send({ sectionId: essay.sections[0]!.id })
      .expect(404);
    // Suppression : idempotente (204) mais sans effet
    await bea.delete(`/api/essays/${essay.id}`).expect(204);

    const after = Essay.parse((await ada.get(`/api/essays/${essay.id}`).expect(200)).body);
    expect(after.title).toBe('À Ada');
  });

  it('un ID d’essai déjà pris par un autre compte est refusé à la création', async () => {
    await bea.post('/api/essays').send({ id: essay.id }).expect(409);
  });

  it('notes : ni lecture ni écriture sur l’essai d’un autre, ni reprise d’un ID', async () => {
    const noteId = newId('note');
    await ada.put(`/api/notes/${noteId}`).send(noteBody(essay.id)).expect(200);

    await bea.get(`/api/notes?essayId=${essay.id}`).expect(404);
    await bea
      .put(`/api/notes/${newId('note')}`)
      .send(noteBody(essay.id))
      .expect(404);

    const own = Essay.parse((await bea.post('/api/essays').send({})).body);
    await bea.put(`/api/notes/${noteId}`).send(noteBody(own.id)).expect(409);
    await bea.delete(`/api/notes/${noteId}`).expect(204);
    expect((await ada.get(`/api/notes?essayId=${essay.id}`).expect(200)).body).toHaveLength(1);
  });

  it('save for later : la note prend le propriétaire de la session, pas celui envoyé', async () => {
    const now = new Date().toISOString();
    const note: Note = {
      id: newId('note'),
      ownerId: 'me',
      essayId: essay.id,
      target: { kind: 'essay', id: essay.id },
      body: 'mis de côté',
      origin: { type: 'savedForLater', fromKind: 'sentence', fromId: 'st_isolation0001' },
      createdAt: now,
      updatedAt: now,
    };
    await ada
      .post(`/api/essays/${essay.id}/ops`)
      .send({ ops: [{ type: 'saveForLater', note }] })
      .expect(200);
    const stored = await t.connection.collection('notes').findOne({ _id: note.id as never });
    expect(stored?.ownerId).toBe(adaId);
  });

  it('indices : ni lecture ni modification pour un autre compte', async () => {
    const tokens = t.app.get(ReviewTokens);
    const token = tokens.issue(
      { userId: adaId, essayId: essay.id, sectionId: essay.sections[0]!.id },
      60_000,
    );
    const hint = (
      await anonymous()
        .post('/api/hints')
        .set('Authorization', `Bearer ${token}`)
        .send({
          essayId: essay.id,
          sentenceId: 'st_isolation0001',
          category: 'negation',
          quote: 'sais pas',
          question: 'Que manque-t-il à cette négation ?',
          explanation: 'À l’écrit, une négation a deux parties.',
        })
        .expect(201)
    ).body as { id: string };
    await bea.get(`/api/hints?essayId=${essay.id}`).expect(404);
    await bea.patch(`/api/hints/${hint.id}`).send({ status: 'dismissed' }).expect(404);
    const mine = (await ada.get(`/api/hints?essayId=${essay.id}`).expect(200)).body as unknown[];
    expect(mine).toHaveLength(1);
  });
});

describe('jeton de relecture (serveur MCP)', () => {
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('lit l’essai relu, ses indices et le carnet de son auteur', async () => {
    const token = t.app
      .get(ReviewTokens)
      .issue({ userId: adaId, essayId: essay.id, sectionId: essay.sections[0]!.id }, 60_000);
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer(token)).expect(200);
    await anonymous().get(`/api/hints?essayId=${essay.id}`).set(bearer(token)).expect(200);
    await anonymous().get('/api/mistakes').set(bearer(token)).expect(200);
  });

  it('rien d’autre : autre essai, autres routes, jeton révoqué ou expiré', async () => {
    const tokens = t.app.get(ReviewTokens);
    const token = tokens.issue(
      { userId: adaId, essayId: essay.id, sectionId: essay.sections[0]!.id },
      60_000,
    );
    const other = Essay.parse((await ada.post('/api/essays').send({})).body);

    await anonymous().get(`/api/essays/${other.id}`).set(bearer(token)).expect(403);
    await anonymous().get('/api/essays').set(bearer(token)).expect(403);
    await anonymous()
      .post(`/api/essays/${essay.id}/ops`)
      .set(bearer(token))
      .send({ ops: [{ type: 'setTitle', title: 'Réécrit' }] })
      .expect(403);
    await anonymous().delete(`/api/essays/${essay.id}`).set(bearer(token)).expect(403);
    await anonymous().get('/api/auth/me').set(bearer(token)).expect(403);

    tokens.revoke(token);
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer(token)).expect(401);
    const expired = tokens.issue(
      { userId: adaId, essayId: essay.id, sectionId: essay.sections[0]!.id },
      -1,
    );
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer(expired)).expect(401);
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer('inconnu')).expect(401);
  });

  it('un jeton pour l’essai d’un autre compte ne donne rien (404)', async () => {
    const beaUser = (await bea.get('/api/auth/me').expect(200)).body as { id: string };
    const token = t.app
      .get(ReviewTokens)
      .issue({ userId: beaUser.id, essayId: essay.id, sectionId: essay.sections[0]!.id }, 60_000);
    await anonymous().get(`/api/essays/${essay.id}`).set(bearer(token)).expect(404);
  });
});
