import { Essay, newId, NoteView, type UpsertNoteRequest, type CurrentUser } from '@plume/shared';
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

/** Essai avec un paragraphe de deux phrases. */
async function seed(): Promise<Essay> {
  const essay = Essay.parse((await http().post('/api/essays').send({ title: 'E' })).body);
  await http()
    .post(`/api/essays/${essay.id}/ops`)
    .send({
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0]!.paragraphs[0]!.id,
          sentences: [
            { id: 'st_aaaaaaaa0001', runs: [{ text: 'Un. ', marks: [] }] },
            { id: 'st_bbbbbbbb0001', runs: [{ text: 'Deux.', marks: [] }] },
          ],
        },
      ],
    })
    .expect(200);
  return essay;
}

const body = (essay: Essay, over: Partial<UpsertNoteRequest> = {}): UpsertNoteRequest => ({
  essayId: essay.id,
  target: { kind: 'sentence', id: 'st_aaaaaaaa0001', excerpt: 'Un.' },
  body: 'Trouver une **source**',
  origin: { type: 'manual' },
  ...over,
});

describe('notes', () => {
  it('crée puis met à jour une note en gardant sa date de création', async () => {
    const essay = await seed();
    const id = newId('note');
    const created = NoteView.parse(
      (await http().put(`/api/notes/${id}`).send(body(essay)).expect(200)).body,
    );
    expect(created).toMatchObject({
      id,
      ownerId: me.id,
      orphan: false,
      body: 'Trouver une **source**',
    });

    await new Promise((r) => setTimeout(r, 10));
    const updated = NoteView.parse(
      (
        await http()
          .put(`/api/notes/${id}`)
          .send(body(essay, { body: 'Modifiée' }))
          .expect(200)
      ).body,
    );
    expect(updated.body).toBe('Modifiée');
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt > created.updatedAt).toBe(true);
  });

  it('liste les notes d’un essai, filtrables par cible', async () => {
    const essay = await seed();
    const paragraphId = essay.sections[0]!.paragraphs[0]!.id;
    await http()
      .put(`/api/notes/${newId('note')}`)
      .send(body(essay))
      .expect(200);
    await http()
      .put(`/api/notes/${newId('note')}`)
      .send(body(essay, { target: { kind: 'paragraph', id: paragraphId } }))
      .expect(200);
    await http()
      .put(`/api/notes/${newId('note')}`)
      .send(body(essay, { target: { kind: 'essay', id: essay.id } }))
      .expect(200);

    const all = NoteView.array().parse((await http().get(`/api/notes?essayId=${essay.id}`)).body);
    expect(all.map((n) => n.target.kind)).toEqual(['sentence', 'paragraph', 'essay']);
    const forParagraph = (
      await http().get(`/api/notes?essayId=${essay.id}&kind=paragraph&targetId=${paragraphId}`)
    ).body;
    expect(forParagraph).toHaveLength(1);
  });

  it('une note devient orpheline quand sa phrase disparaît, et se rattache si elle revient', async () => {
    const essay = await seed();
    const paragraphId = essay.sections[0]!.paragraphs[0]!.id;
    await http()
      .put(`/api/notes/${newId('note')}`)
      .send(body(essay))
      .expect(200);
    const setSentences = (sentences: { id: string; text: string }[]) =>
      http()
        .post(`/api/essays/${essay.id}/ops`)
        .send({
          ops: [
            {
              type: 'setParagraph',
              paragraphId,
              sentences: sentences.map((s) => ({ id: s.id, runs: [{ text: s.text, marks: [] }] })),
            },
          ],
        })
        .expect(200);
    const orphanFlags = async () =>
      ((await http().get(`/api/notes?essayId=${essay.id}`)).body as NoteView[]).map(
        (n) => n.orphan,
      );

    await setSentences([{ id: 'st_bbbbbbbb0001', text: 'Deux.' }]);
    expect(await orphanFlags()).toEqual([true]);
    // La note n'est pas perdue ; si la phrase revient (undo), elle se rattache
    await setSentences([
      { id: 'st_aaaaaaaa0001', text: 'Un. ' },
      { id: 'st_bbbbbbbb0001', text: 'Deux.' },
    ]);
    expect(await orphanFlags()).toEqual([false]);
  });

  it('supprime une note de façon idempotente', async () => {
    const essay = await seed();
    const id = newId('note');
    await http().put(`/api/notes/${id}`).send(body(essay)).expect(200);
    await http().delete(`/api/notes/${id}`).expect(204);
    await http().delete(`/api/notes/${id}`).expect(204);
    expect((await http().get(`/api/notes?essayId=${essay.id}`)).body).toEqual([]);
  });

  it('valide les entrées et refuse un essai inconnu ou un changement d’essai', async () => {
    const essay = await seed();
    const other = await seed();
    await http().get('/api/notes').expect(400);
    await http().put('/api/notes/pas-un-id').send(body(essay)).expect(400);
    await http()
      .put(`/api/notes/${newId('note')}`)
      .send(body(essay, { target: { kind: 'page' as never, id: 'x' } }))
      .expect(400);
    await http()
      .put(`/api/notes/${newId('note')}`)
      .send(body(essay, { essayId: newId('essay') }))
      .expect(404);
    await http()
      .get(`/api/notes?essayId=${newId('essay')}`)
      .expect(404);

    const id = newId('note');
    await http().put(`/api/notes/${id}`).send(body(essay)).expect(200);
    await http().put(`/api/notes/${id}`).send(body(other)).expect(400);
  });
});
