import { Essay, Mistake, STARTER_MISTAKES } from '@plume/shared';
import { starterMistakeId } from '../mistakes/mistakes.service';
import { createTestApp, type TestApp } from '../testing/test-app';

jest.setTimeout(120_000);

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterEach(() => t.reset());
afterAll(() => t.close());

const ESSAY_ID = 'es_legacy0000001';
const now = new Date('2026-11-01T10:00:00.000Z');

/** Données telles qu'avant l'authentification : tout appartient à « me ». */
async function seedLegacy(): Promise<void> {
  const db = t.connection;
  await db.collection('essays').insertOne({
    _id: ESSAY_ID as never,
    ownerId: 'me',
    title: 'Mon vieil essai',
    stage: 'cadrage',
    sections: [
      {
        id: 'sc_legacy0000001',
        title: '',
        paragraphs: [{ id: 'pg_legacy0000001', sentences: [] }],
      },
    ],
    wordCount: 0,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('notes').insertOne({
    _id: 'nt_legacy0000001' as never,
    ownerId: 'me',
    essayId: ESSAY_ID,
    target: { kind: 'essay', id: ESSAY_ID },
    body: 'ancienne note',
    origin: { type: 'manual' },
    createdAt: now,
    updatedAt: now,
  });
  const starter = STARTER_MISTAKES[0]!;
  const { id: _id, ...input } = starter;
  await db.collection('mistakes').insertMany([
    {
      _id: starter.id as never,
      ...input,
      ownerId: 'me',
      status: 'learned',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: 'er_legacy0000001' as never,
      category: 'negation',
      example: 'je sais pas',
      correction: 'je ne sais pas',
      rule: 'ne… pas',
      status: 'active',
      ownerId: 'me',
      createdAt: now,
      updatedAt: now,
    },
  ]);
}

describe('migration des données d’avant l’authentification', () => {
  it('le premier compte reçoit tout ; le carnet de départ prend ses IDs de compte', async () => {
    await seedLegacy();
    const { agent, user } = await t.login('Ada');

    const essays = (await agent.get('/api/essays').expect(200)).body as { id: string }[];
    expect(essays.map((e) => e.id)).toEqual([ESSAY_ID]);
    const essay = Essay.parse((await agent.get(`/api/essays/${ESSAY_ID}`).expect(200)).body);
    expect(essay.ownerId).toBe(user.id);
    expect((await agent.get(`/api/notes?essayId=${ESSAY_ID}`).expect(200)).body).toHaveLength(1);

    const carnet = Mistake.array().parse((await agent.get('/api/mistakes').expect(200)).body);
    const starterId = starterMistakeId(STARTER_MISTAKES[0]!.id, user.id);
    expect(carnet.map((m) => m.id).sort()).toEqual(['er_legacy0000001', starterId].sort());
    // L'entrée modifiée garde son état ; un nouvel import du carnet de départ ne la duplique pas
    expect(carnet.find((m) => m.id === starterId)?.status).toBe('learned');
    const imported = Mistake.array().parse(
      (await agent.post('/api/mistakes/starter').expect(200)).body,
    );
    expect(imported).toHaveLength(STARTER_MISTAKES.length + 1);
    expect(imported.find((m) => m.id === starterId)?.status).toBe('learned');

    expect(await t.connection.collection('essays').countDocuments({ ownerId: 'me' })).toBe(0);
  });

  it('les comptes suivants ne reçoivent rien, et une reconnexion ne migre pas deux fois', async () => {
    await t.login('Ada');
    await seedLegacy(); // arrivées après la création du premier compte : elles restent à « me »
    const bea = await t.login('Béa');
    expect((await bea.agent.get('/api/essays').expect(200)).body).toEqual([]);
    const ada = await t.login('Ada');
    expect((await ada.agent.get('/api/essays').expect(200)).body).toEqual([]);
    expect(await t.connection.collection('essays').countDocuments({ ownerId: 'me' })).toBe(1);
  });

  it('deux premières connexions simultanées : un seul compte reçoit les données', async () => {
    await seedLegacy();
    const [a, b] = await Promise.all([t.login('Ada'), t.login('Béa')]);
    const counts = await Promise.all(
      [a, b].map(async (s) => ((await s.agent.get('/api/essays').expect(200)).body as []).length),
    );
    expect(counts.sort()).toEqual([0, 1]);
  });
});
