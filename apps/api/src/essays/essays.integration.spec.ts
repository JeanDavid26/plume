import {
  Essay,
  EssaySummary,
  newId,
  type EssayOp,
  type Note,
  type CurrentUser,
} from '@plume/shared';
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

async function createEssay(title = 'Mon essai'): Promise<Essay> {
  const res = await http().post('/api/essays').send({ title }).expect(201);
  return Essay.parse(res.body);
}

function writeParagraph(essay: Essay, sentences: [string, string][]): EssayOp {
  return {
    type: 'setParagraph',
    paragraphId: essay.sections[0]!.paragraphs[0]!.id,
    sentences: sentences.map(([id, text]) => ({ id, runs: [{ text, marks: [] }] })),
  };
}

function saveForLaterNote(essayId: string, body: string): Note {
  const now = new Date().toISOString();
  return {
    id: newId('note'),
    ownerId: me.id,
    essayId,
    target: { kind: 'essay', id: essayId },
    body,
    origin: { type: 'savedForLater', fromKind: 'sentence', fromId: 'st_aaaaaaaa0001' },
    createdAt: now,
    updatedAt: now,
  };
}

const notesOf = (essayId: string) => t.connection.collection('notes').find({ essayId }).toArray();

describe('essais : création, lecture, liste, renommage', () => {
  it('crée un essai valide avec une section et un paragraphe vides', async () => {
    const essay = await createEssay();
    expect(essay.title).toBe('Mon essai');
    expect(essay.ownerId).toBe(me.id);
    expect(essay.sections).toHaveLength(1);
    expect(essay.sections[0]!.paragraphs).toEqual([
      { id: expect.stringMatching(/^pg_/), sentences: [] },
    ]);

    const res = await http().get(`/api/essays/${essay.id}`).expect(200);
    expect(res.body).toEqual(essay);
  });

  it('création idempotente avec un ID fourni par le client', async () => {
    const id = newId('essay');
    const first = await http().post('/api/essays').send({ id, title: 'A' }).expect(201);
    const again = await http().post('/api/essays').send({ id, title: 'B' }).expect(200);
    expect(again.body).toEqual(first.body);
  });

  it('liste les essais du plus récent au plus ancien, avec leur nombre de mots', async () => {
    const a = await createEssay('A');
    const b = await createEssay('B');
    await http()
      .post(`/api/essays/${a.id}/ops`)
      .send({ ops: [writeParagraph(a, [['st_aaaaaaaa0001', 'Le chat dort. ']])] })
      .expect(200);

    const res = await http().get('/api/essays').expect(200);
    const list = EssaySummary.array().parse(res.body);
    expect(list.map((e) => [e.id, e.wordCount])).toEqual([
      [a.id, 3],
      [b.id, 0],
    ]);
  });

  it('renomme un essai et refuse un titre trop long', async () => {
    const essay = await createEssay();
    const res = await http()
      .patch(`/api/essays/${essay.id}`)
      .send({ title: 'Nouveau' })
      .expect(200);
    expect(res.body.title).toBe('Nouveau');
    await http()
      .patch(`/api/essays/${essay.id}`)
      .send({ title: 'x'.repeat(201) })
      .expect(400);
  });

  it('change l’étape d’un essai, visible dans la liste, sans toucher au titre', async () => {
    const essay = await createEssay();
    expect(essay.stage).toBe('cadrage');
    const res = await http()
      .patch(`/api/essays/${essay.id}`)
      .send({ stage: 'rewrite' })
      .expect(200);
    expect(res.body).toMatchObject({ stage: 'rewrite', title: essay.title });
    const list = (await http().get('/api/essays').expect(200)).body as EssaySummary[];
    expect(list.find((e) => e.id === essay.id)?.stage).toBe('rewrite');
    await http().patch(`/api/essays/${essay.id}`).send({ stage: 'fini' }).expect(400);
    await http().patch(`/api/essays/${essay.id}`).send({}).expect(400);
  });

  it('lit au cadrage un essai enregistré avant l’ajout des étapes', async () => {
    const essay = await createEssay();
    await t.connection
      .collection('essays')
      .updateOne({ _id: essay.id as never }, { $unset: { stage: '' } });
    expect((await http().get(`/api/essays/${essay.id}`).expect(200)).body.stage).toBe('cadrage');
    const list = (await http().get('/api/essays').expect(200)).body as EssaySummary[];
    expect(list.find((e) => e.id === essay.id)?.stage).toBe('cadrage');
  });

  it('404 pour un essai inconnu, 400 pour un ID mal formé', async () => {
    await http()
      .get(`/api/essays/${newId('essay')}`)
      .expect(404);
    const res = await http().get('/api/essays/pas-un-id').expect(400);
    expect(res.body.issues).toEqual([{ path: '', message: 'ID de type "essay" invalide' }]);
  });
});

describe('POST /essays/:id/ops', () => {
  it('applique un lot et persiste le résultat', async () => {
    const essay = await createEssay();
    const res = await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({
        ops: [
          { type: 'setTitle', title: 'Titre modifié' },
          writeParagraph(essay, [
            ['st_aaaaaaaa0001', 'Le chat dort. '],
            ['st_bbbbbbbb0001', 'Le chien court.'],
          ]),
        ],
      })
      .expect(200);
    expect(res.body).toEqual({ updatedAt: expect.any(String), wordCount: 6 });

    const saved = Essay.parse((await http().get(`/api/essays/${essay.id}`)).body);
    expect(saved.title).toBe('Titre modifié');
    expect(saved.updatedAt).toBe(res.body.updatedAt);
    expect(saved.sections[0]!.paragraphs[0]!.sentences.map((s) => s.id)).toEqual([
      'st_aaaaaaaa0001',
      'st_bbbbbbbb0001',
    ]);
  });

  it('refuse un lot invalide (400) et un essai inconnu (404)', async () => {
    const essay = await createEssay();
    await http().post(`/api/essays/${essay.id}/ops`).send({ ops: [] }).expect(400);
    await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({ ops: [{ type: 'setTitle' }] })
      .expect(400);
    await http()
      .post(`/api/essays/${newId('essay')}/ops`)
      .send({ ops: [{ type: 'setTitle', title: 'x' }] })
      .expect(404);
  });

  it('save for later : retire le texte et crée la note dans la même transaction', async () => {
    const essay = await createEssay();
    await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({
        ops: [
          writeParagraph(essay, [
            ['st_aaaaaaaa0001', 'Le chat dort. '],
            ['st_bbbbbbbb0001', 'Le chien court.'],
          ]),
        ],
      })
      .expect(200);

    const note = saveForLaterNote(essay.id, 'Le chat dort.');
    const ops: EssayOp[] = [
      writeParagraph(essay, [['st_bbbbbbbb0001', 'Le chien court.']]),
      { type: 'saveForLater', note },
    ];
    await http().post(`/api/essays/${essay.id}/ops`).send({ ops }).expect(200);
    // Rejeu du même lot (file hors ligne) : pas de doublon
    await http().post(`/api/essays/${essay.id}/ops`).send({ ops }).expect(200);

    const notes = await notesOf(essay.id);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ _id: note.id, body: 'Le chat dort.' });
    const saved = Essay.parse((await http().get(`/api/essays/${essay.id}`)).body);
    expect(saved.sections[0]!.paragraphs[0]!.sentences.map((s) => s.id)).toEqual([
      'st_bbbbbbbb0001',
    ]);
  });

  it('refuse une note save for later rattachée à un autre essai', async () => {
    const essay = await createEssay();
    const other = await createEssay('Autre');
    await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({ ops: [{ type: 'saveForLater', note: saveForLaterNote(other.id, 'x') }] })
      .expect(400);
  });

  it('annule toute la transaction si le résultat est incohérent (422)', async () => {
    const essay = await createEssay();
    // Deux paragraphes, puis la même phrase placée dans les deux : ID en double
    const structured = await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({
        ops: [
          {
            type: 'setStructure',
            sections: [
              {
                id: essay.sections[0]!.id,
                title: '',
                paragraphIds: [essay.sections[0]!.paragraphs[0]!.id, 'pg_secondpara01'],
              },
            ],
          },
        ],
      })
      .expect(200);
    const before = (await http().get(`/api/essays/${essay.id}`)).body;
    expect(before.updatedAt).toBe(structured.body.updatedAt);

    const res = await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({
        ops: [
          writeParagraph(essay, [['st_aaaaaaaa0001', 'Une phrase. ']]),
          {
            type: 'setParagraph',
            paragraphId: 'pg_secondpara01',
            sentences: [{ id: 'st_aaaaaaaa0001', runs: [{ text: 'Une phrase. ', marks: [] }] }],
          },
          { type: 'saveForLater', note: saveForLaterNote(essay.id, 'perdue ?') },
        ],
      })
      .expect(422);
    expect(res.body.issues).toEqual(['phrase st_aaaaaaaa0001 en double']);

    expect((await http().get(`/api/essays/${essay.id}`)).body).toEqual(before);
    expect(await notesOf(essay.id)).toHaveLength(0);
  });
});

describe('suppression et duplication', () => {
  it('supprime un essai et ses notes, de façon idempotente', async () => {
    const essay = await createEssay();
    await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({ ops: [{ type: 'saveForLater', note: saveForLaterNote(essay.id, 'note') }] })
      .expect(200);
    expect(await notesOf(essay.id)).toHaveLength(1);

    await http().delete(`/api/essays/${essay.id}`).expect(204);
    await http().get(`/api/essays/${essay.id}`).expect(404);
    expect(await notesOf(essay.id)).toHaveLength(0);
    await http().delete(`/api/essays/${essay.id}`).expect(204);
  });

  it('duplique un essai et ses notes avec de nouveaux IDs', async () => {
    const essay = await createEssay('Original');
    const note: Note = {
      ...saveForLaterNote(essay.id, 'À propos du chat'),
      target: { kind: 'sentence', id: 'st_aaaaaaaa0001' },
      origin: { type: 'manual' },
    };
    await http()
      .post(`/api/essays/${essay.id}/ops`)
      .send({
        ops: [
          writeParagraph(essay, [['st_aaaaaaaa0001', 'Le chat dort.']]),
          { type: 'saveForLater', note },
        ],
      })
      .expect(200);

    const res = await http().post(`/api/essays/${essay.id}/duplicate`).expect(201);
    const copy = Essay.parse(res.body);
    expect(copy.id).not.toBe(essay.id);
    expect(copy.title).toBe('Original (copie)');
    const copiedSentence = copy.sections[0]!.paragraphs[0]!.sentences[0]!;
    expect(copiedSentence.id).not.toBe('st_aaaaaaaa0001');
    expect(copiedSentence.variants[0]!.runs).toEqual([{ text: 'Le chat dort.', marks: [] }]);

    const copiedNotes = await notesOf(copy.id);
    expect(copiedNotes).toHaveLength(1);
    expect(copiedNotes[0]!._id).not.toBe(note.id);
    expect(copiedNotes[0]!.target).toEqual({ kind: 'sentence', id: copiedSentence.id });
    // L'original est intact
    expect(await notesOf(essay.id)).toHaveLength(1);
  });
});
