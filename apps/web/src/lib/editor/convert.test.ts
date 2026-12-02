import { describe, expect, it } from 'vitest';
import type { Essay } from '@plume/shared';
import { contentFromEssay, contentToDoc, docToContent, UnsegmentedTextError } from './convert.js';
import { essaySchema } from './schema.js';

const now = '2026-12-02T10:00:00.000Z';

const essay: Essay = {
  id: 'es_abcdefgh0001',
  ownerId: 'me',
  title: 'Essai',
  stage: 'cadrage',
  createdAt: now,
  updatedAt: now,
  sections: [
    {
      id: 'sc_abcdefgh0001',
      title: 'Introduction',
      paragraphs: [
        {
          id: 'pg_abcdefgh0001',
          sentences: [
            {
              id: 'st_aaaaaaaa0001',
              activeVariantId: 'vr_alternat01',
              variants: [
                {
                  id: 'vr_aaaaaaaa0001',
                  runs: [{ text: 'Première version. ', marks: [] }],
                  createdAt: now,
                },
                {
                  id: 'vr_alternat01',
                  runs: [
                    { text: 'Écrire oblige à ', marks: [] },
                    { text: 'ralentir', marks: ['bold', 'italic'] },
                    { text: '. ', marks: [] },
                  ],
                  createdAt: now,
                },
              ],
            },
            {
              id: 'st_bbbbbbbb0001',
              activeVariantId: 'vr_bbbbbbbb0001',
              variants: [
                {
                  id: 'vr_bbbbbbbb0001',
                  runs: [{ text: 'Et c’est bien.', marks: [] }],
                  createdAt: now,
                },
              ],
            },
          ],
        },
      ],
    },
    { id: 'sc_abcdefgh0002', title: '', paragraphs: [] },
  ],
};

describe('conversion essai ↔ document', () => {
  it('prend la variante active de chaque phrase', () => {
    const c = contentFromEssay(essay);
    expect(c.sections[0]!.paragraphs[0]!.sentences[0]!.runs[1]).toEqual({
      text: 'ralentir',
      marks: ['bold', 'italic'],
    });
  });

  it('construit un document valide et revient au même contenu', () => {
    const c = contentFromEssay(essay);
    const doc = contentToDoc(c, () => 'pg_generated001');
    doc.check();
    expect(doc.child(0).child(0).textContent).toBe('Introduction');
    expect(doc.child(0).child(1).textContent).toBe('Écrire oblige à ralentir. Et c’est bien.');

    const back = docToContent(doc);
    // La section vide a reçu un paragraphe vide
    expect(back.sections[1]!.paragraphs).toEqual([{ id: 'pg_generated001', sentences: [] }]);
    expect(back.sections[0]).toEqual(c.sections[0]);
  });

  it('pose le mark sentence à l’extérieur des marques de mise en forme', () => {
    const doc = contentToDoc(contentFromEssay(essay), () => 'pg_generated001');
    const bold = doc.child(0).child(1).child(1);
    expect(bold.text).toBe('ralentir');
    expect(bold.marks.map((m) => m.type.name)).toEqual(['sentence', 'bold', 'italic']);
  });

  it('refuse de lire un paragraphe dont le texte n’est pas segmenté', () => {
    const s = essaySchema;
    const doc = s.nodes.doc!.create(null, [
      s.nodes.section!.create({ id: 'sc_abcdefgh0001' }, [
        s.nodes.sectionTitle!.create(),
        s.nodes.paragraph!.create({ id: 'pg_abcdefgh0001' }, s.text('Pas de mark.')),
      ]),
    ]);
    expect(() => docToContent(doc)).toThrow(UnsegmentedTextError);
  });
});
