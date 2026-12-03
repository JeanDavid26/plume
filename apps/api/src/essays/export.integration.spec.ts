import JSZip from 'jszip';
import { Essay, newId } from '@plume/shared';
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

/** Essai : une phrase avec une variante active différente de l'originale, en italique. */
async function seed(): Promise<Essay> {
  const essay = Essay.parse(
    (await http().post('/api/essays').send({ title: 'Pourquoi écrire ?' })).body,
  );
  const section = essay.sections[0]!;
  const now = new Date().toISOString();
  await http()
    .post(`/api/essays/${essay.id}/ops`)
    .send({
      ops: [
        {
          type: 'setStructure',
          sections: [
            { id: section.id, title: '', paragraphIds: [section.paragraphs[0]!.id] },
            { id: 'sc_exportsec002', title: 'Les limites', paragraphIds: ['pg_exportpar002'] },
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: section.paragraphs[0]!.id,
          sentences: [
            { id: 'st_exportsen001', runs: [{ text: 'Version abandonnée. ', marks: [] }] },
            { id: 'st_exportsen002', runs: [{ text: 'Fin.', marks: [] }] },
          ],
        },
        {
          type: 'addVariant',
          sentenceId: 'st_exportsen001',
          variant: {
            id: 'vr_exportvar001',
            runs: [
              { text: 'Écrire oblige à ', marks: [] },
              { text: 'ralentir', marks: ['italic'] },
              { text: '. ', marks: [] },
            ],
            createdAt: now,
          },
        },
        { type: 'activateVariant', sentenceId: 'st_exportsen001', variantId: 'vr_exportvar001' },
        {
          type: 'setParagraph',
          paragraphId: 'pg_exportpar002',
          sentences: [{ id: 'st_exportsen003', runs: [{ text: 'La main fatigue.', marks: [] }] }],
        },
      ],
    })
    .expect(200);
  return essay;
}

describe('export', () => {
  it('Markdown : variantes actives seulement, en pièce jointe', async () => {
    const essay = await seed();
    const res = await http().get(`/api/essays/${essay.id}/export?format=md`).expect(200);
    expect(res.headers['content-type']).toBe('text/markdown; charset=utf-8');
    expect(res.headers['content-disposition']).toContain('filename="pourquoi-ecrire.md"');
    expect(res.text).toBe(
      '# Pourquoi écrire ?\n\nÉcrire oblige à *ralentir*. Fin.\n\n## Les limites\n\nLa main fatigue.\n',
    );
  });

  it('DOCX : document Word valide avec titres, mise en forme et variantes actives', async () => {
    const essay = await seed();
    const res = await http()
      .get(`/api/essays/${essay.id}/export?format=docx`)
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(res.headers['content-disposition']).toContain('filename="pourquoi-ecrire.docx"');

    const zip = await JSZip.loadAsync(res.body as Buffer);
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('Pourquoi écrire ?');
    expect(xml).toContain('w:val="Title"');
    expect(xml).toContain('Les limites');
    expect(xml).toContain('w:val="Heading1"');
    expect(xml).toContain('ralentir');
    expect(xml).toMatch(/<w:i\/>[\s\S]*?ralentir/);
    expect(xml).not.toContain('Version abandonnée');
  });

  it('PDF : document A4 valide, nommé d’après le titre', async () => {
    const essay = await seed();
    const res = await http()
      .get(`/api/essays/${essay.id}/export?format=pdf`)
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toContain('filename="pourquoi-ecrire.pdf"');
    const pdf = (res.body as Buffer).toString('latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf).toMatch(/\/MediaBox \[0 0 595\.28 841\.89\]/);
    // Police Inter embarquée (sous-ensemble)
    expect(pdf).toMatch(/\/FontFile2|\/FontFile3|\/FontFile/);
  });

  it('refuse un format inconnu et un essai inexistant', async () => {
    const essay = await seed();
    await http().get(`/api/essays/${essay.id}/export?format=odt`).expect(400);
    await http()
      .get(`/api/essays/${newId('essay')}/export?format=md`)
      .expect(404);
  });
});
