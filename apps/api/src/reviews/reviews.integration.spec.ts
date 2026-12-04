import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { Essay, HintView, Review } from '@plume/shared';
import { createTestApp, type TestAgent, type TestApp } from '../testing/test-app';
import { SERVER_REVIEW_ENABLED } from './reviews.service';

jest.setTimeout(120_000);

let t: TestApp;
let http: () => TestAgent;

// Le faux `claude` passe par le vrai serveur MCP, qui appelle l'API : elle doit écouter
beforeAll(async () => {
  t = await createTestApp();
  await t.app.listen(0, '127.0.0.1');
  const { port } = t.app.getHttpServer().address() as AddressInfo;
  process.env.PLUME_API_URL = `http://127.0.0.1:${port}/api`;
  process.env.PLUME_CLAUDE_BIN = resolve(__dirname, '../../scripts/fake-claude.cjs');
});
// Chaque test commence connecté (reset vide aussi les comptes et les sessions)
beforeEach(async () => {
  const session = await t.login();
  http = () => session.agent;
});
afterEach(async () => {
  delete process.env.FAKE_CLAUDE_FAIL;
  await t.reset();
});
afterAll(async () => {
  delete process.env.PLUME_API_URL;
  delete process.env.PLUME_CLAUDE_BIN;
  await t.close();
});

async function seed(text = 'Bon, la dette technique ralentit les équipes.'): Promise<Essay> {
  const essay = Essay.parse((await http().post('/api/essays').send({ title: 'E' })).body);
  await http()
    .post(`/api/essays/${essay.id}/ops`)
    .send({
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0]!.paragraphs[0]!.id,
          sentences: text ? [{ id: 'st_review000001', runs: [{ text, marks: [] }] }] : [],
        },
      ],
    })
    .expect(200);
  return essay;
}

async function waitForEnd(id: string): Promise<Review> {
  for (let i = 0; i < 100; i++) {
    const review = Review.parse((await http().get(`/api/reviews/${id}`).expect(200)).body);
    if (review.status !== 'running') return review;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Relecture jamais terminée');
}

describe('reviews', () => {
  it('relit une section : claude → serveur MCP → indice enregistré', async () => {
    const essay = await seed();
    const started = Review.parse(
      (
        await http()
          .post(`/api/essays/${essay.id}/reviews`)
          .send({ sectionId: essay.sections[0]!.id })
          .expect(201)
      ).body,
    );
    expect(started.status).toBe('running');

    // Une seule relecture à la fois par essai
    await http()
      .post(`/api/essays/${essay.id}/reviews`)
      .send({ sectionId: essay.sections[0]!.id })
      .expect(409);

    const done = await waitForEnd(started.id);
    expect(done).toMatchObject({ status: 'done', hintCount: 1 });
    const hints = HintView.array().parse((await http().get(`/api/hints?essayId=${essay.id}`)).body);
    expect(hints).toEqual([
      expect.objectContaining({
        sentenceId: 'st_review000001',
        quote: 'Bon,',
        category: 'redondance',
      }),
    ]);
  });

  it('rapporte l’échec de Claude Code', async () => {
    process.env.FAKE_CLAUDE_FAIL = '1';
    const essay = await seed();
    const started = (
      await http()
        .post(`/api/essays/${essay.id}/reviews`)
        .send({ sectionId: essay.sections[0]!.id })
        .expect(201)
    ).body as Review;
    const failed = await waitForEnd(started.id);
    expect(failed.status).toBe('failed');
    expect(failed.error).toMatch(/Quota atteint/);
  });

  it('refuse une section vide ou inconnue', async () => {
    const essay = await seed('');
    await http()
      .post(`/api/essays/${essay.id}/reviews`)
      .send({ sectionId: essay.sections[0]!.id })
      .expect(422);
    await http()
      .post(`/api/essays/${essay.id}/reviews`)
      .send({ sectionId: 'sc_inconnue0001' })
      .expect(404);
  });
});

describe('relecture côté serveur désactivée (PLUME_SERVER_REVIEW=0)', () => {
  let off: TestApp;
  beforeAll(async () => {
    off = await createTestApp({
      override: (b) => b.overrideProvider(SERVER_REVIEW_ENABLED).useValue(false),
    });
  });
  afterAll(() => off.close());

  it('le front le sait, et le bouton « Relire » est refusé', async () => {
    const { agent } = await off.login('Ada');
    expect((await agent.get('/api/features').expect(200)).body).toEqual({ serverReview: false });
    const essay = Essay.parse((await agent.post('/api/essays').send({})).body);
    const refused = await agent
      .post(`/api/essays/${essay.id}/reviews`)
      .send({ sectionId: essay.sections[0]!.id })
      .expect(403);
    expect(refused.body.message).toContain('Accès Claude');
  });
});

describe('fonctions de l’instance', () => {
  it('relecture côté serveur active par défaut', async () => {
    expect((await http().get('/api/features').expect(200)).body).toEqual({ serverReview: true });
  });
});
