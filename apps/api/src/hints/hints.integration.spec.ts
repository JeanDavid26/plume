import { Essay, HintView, type CreateHintRequest } from '@plume/shared';
import { createTestApp, type TestAgent, type TestApp } from '../testing/test-app';

jest.setTimeout(120_000);

let t: TestApp;
let http: () => TestAgent;

beforeAll(async () => {
  t = await createTestApp();
});
// Chaque test commence connecté (reset vide aussi les comptes et les sessions)
beforeEach(async () => {
  const session = await t.login();
  http = () => session.agent;
});
afterEach(() => t.reset());
afterAll(() => t.close());

const SENTENCE = 'st_hinttest0001';

/** Essai d'une phrase fautive. */
async function seed(text = 'Hier, j’ai cloner le dépôt. '): Promise<Essay> {
  const essay = Essay.parse((await http().post('/api/essays').send({ title: 'E' })).body);
  await http()
    .post(`/api/essays/${essay.id}/ops`)
    .send({
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0]!.paragraphs[0]!.id,
          sentences: [{ id: SENTENCE, runs: [{ text, marks: [] }] }],
        },
      ],
    })
    .expect(200);
  return essay;
}

const body = (essay: Essay, over: Partial<CreateHintRequest> = {}): CreateHintRequest => ({
  essayId: essay.id,
  sentenceId: SENTENCE,
  category: 'infinitif-participe',
  quote: 'j’ai cloner',
  question: 'Après « j’ai », infinitif ou participe ?',
  explanation: 'Remplace par « vendre » ou « vendu » : si « vendu » marche, le verbe finit en -é.',
  ...over,
});

const list = async (essay: Essay) =>
  HintView.array().parse((await http().get(`/api/hints?essayId=${essay.id}`).expect(200)).body);

describe('hints', () => {
  it('enregistre un indice qui pointe sans corriger, au niveau 1', async () => {
    const essay = await seed();
    const hint = HintView.parse(
      (await http().post('/api/hints').send(body(essay)).expect(201)).body,
    );
    expect(hint).toMatchObject({ level: 1, status: 'open', orphan: false, quote: 'j’ai cloner' });
    expect(await list(essay)).toHaveLength(1);
  });

  it('refuse un indice qui donne la correction, avec le motif', async () => {
    const essay = await seed();
    const res = await http()
      .post('/api/hints')
      .send(body(essay, { explanation: 'Écris plutôt « j’ai cloné ».' }))
      .expect(422);
    expect(res.body.message).toMatch(/forme corrigée/);
    expect(await list(essay)).toEqual([]);
  });

  it('refuse un passage absent de la phrase ou une phrase inconnue', async () => {
    const essay = await seed();
    await http()
      .post('/api/hints')
      .send(body(essay, { quote: 'inventé' }))
      .expect(422);
    await http()
      .post('/api/hints')
      .send(body(essay, { sentenceId: 'st_inconnue0001' }))
      .expect(422);
    await http()
      .post('/api/hints')
      .send(body(essay, { category: 'style' as never }))
      .expect(400);
  });

  it('ne duplique pas un indice encore ouvert', async () => {
    const essay = await seed();
    await http().post('/api/hints').send(body(essay)).expect(201);
    await http().post('/api/hints').send(body(essay)).expect(201);
    expect(await list(essay)).toHaveLength(1);
  });

  it('révèle le niveau suivant, puis marque l’indice corrigé', async () => {
    const essay = await seed();
    const { id } = (await http().post('/api/hints').send(body(essay)).expect(201)).body as {
      id: string;
    };
    await http().patch(`/api/hints/${id}`).send({ level: 2 }).expect(200);
    await http().patch(`/api/hints/${id}`).send({ status: 'fixed' }).expect(200);
    expect(await list(essay)).toEqual([expect.objectContaining({ level: 2, status: 'fixed' })]);
    await http().patch(`/api/hints/${id}`).send({ level: 4 }).expect(400);
  });

  it('signale un indice orphelin quand sa phrase disparaît, et le supprime avec l’essai', async () => {
    const essay = await seed();
    await http().post('/api/hints').send(body(essay)).expect(201);
    await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({
        ops: [
          {
            type: 'setParagraph',
            paragraphId: essay.sections[0]!.paragraphs[0]!.id,
            sentences: [{ id: 'st_autre000001', runs: [{ text: 'Autre.', marks: [] }] }],
          },
        ],
      })
      .expect(200);
    expect((await list(essay))[0]?.orphan).toBe(true);

    await http().delete(`/api/essays/${essay.id}`).expect(204);
    expect(await t.connection.collection('hints').countDocuments()).toBe(0);
  });
});
