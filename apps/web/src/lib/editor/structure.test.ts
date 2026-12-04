import { describe, expect, it } from 'vitest';
import { undo } from '@tiptap/pm/history';
import { outlineOf, stepTarget } from './outline.js';
import { addSection, applyMove, blockTextStart, moveParagraph, moveSection } from './structure.js';
import { content, createTestState } from './testing/editor-state.js';
import { sentencesKey } from './plugins/sentences.js';

const essay = () =>
  createTestState(
    content(
      {
        id: 'sc_section0001',
        title: 'Intro',
        paragraphs: [
          [
            'pg_paragraph01',
            [
              ['st_aaaaaaaa0001', 'Première phrase. '],
              ['st_aaaaaaaa0002', 'Suite du paragraphe.'],
            ],
          ],
          ['pg_paragraph02', [['st_bbbbbbbb0001', 'Deuxième.']]],
        ],
      },
      {
        id: 'sc_section0002',
        title: 'Corps',
        paragraphs: [['pg_paragraph03', [['st_cccccccc0001', 'Troisième.']]]],
      },
    ),
  );

/** Forme compacte du plan : [titre, ...ids de paragraphes]. */
const shape = (t: ReturnType<typeof createTestState>) =>
  outlineOf(t.state.doc).map((s) => [s.title, ...s.paragraphs.map((p) => p.id.slice(-2))]);

describe('outlineOf', () => {
  it('donne le texte de chaque paragraphe, avec sa mise en forme', () => {
    const outline = outlineOf(essay().state.doc);
    expect(outline[0]).toEqual({
      id: 'sc_section0001',
      title: 'Intro',
      paragraphs: [
        {
          id: 'pg_paragraph01',
          summary: 'Première phrase. Suite du paragraphe.',
          runs: [{ text: 'Première phrase. Suite du paragraphe.', marks: [] }],
          empty: false,
        },
        {
          id: 'pg_paragraph02',
          summary: 'Deuxième.',
          runs: [{ text: 'Deuxième.', marks: [] }],
          empty: false,
        },
      ],
    });
  });

  it('signale un paragraphe vide', () => {
    const t = essay();
    t.run(addSection(t.newId));
    expect(outlineOf(t.state.doc)[2]!.paragraphs[0]).toMatchObject({ summary: '', empty: true });
  });
});

describe('déplacements', () => {
  it('déplace une section avant une autre ou à la fin', () => {
    const t = essay();
    t.run(moveSection('sc_section0002', 'sc_section0001'));
    expect(shape(t)).toEqual([
      ['Corps', '03'],
      ['Intro', '01', '02'],
    ]);
    t.run(moveSection('sc_section0002', null));
    expect(shape(t)).toEqual([
      ['Intro', '01', '02'],
      ['Corps', '03'],
    ]);
    t.state.doc.check();
  });

  it('déplace un paragraphe dans sa section ou vers une autre', () => {
    const t = essay();
    t.run(moveParagraph('pg_paragraph02', 'sc_section0001', 'pg_paragraph01', t.newId));
    expect(shape(t)[0]).toEqual(['Intro', '02', '01']);
    t.run(moveParagraph('pg_paragraph01', 'sc_section0002', null, t.newId));
    expect(shape(t)).toEqual([
      ['Intro', '02'],
      ['Corps', '03', '01'],
    ]);
    t.state.doc.check();
  });

  it('une section vidée garde un paragraphe vide', () => {
    const t = essay();
    t.run(moveParagraph('pg_paragraph03', 'sc_section0001', null, t.newId));
    const outline = outlineOf(t.state.doc);
    expect(outline[1]!.paragraphs).toHaveLength(1);
    expect(outline[1]!.paragraphs[0]!.empty).toBe(true);
    t.state.doc.check();
  });

  it('le paragraphe déplacé garde ses IDs et n’est pas re-segmenté', () => {
    const t = essay();
    t.run(moveParagraph('pg_paragraph01', 'sc_section0002', null, t.newId));
    expect(sentencesKey.getState(t.state)!.dirty.has('pg_paragraph01')).toBe(false);
    const moved = t.state.doc.child(1).child(2);
    expect(moved.attrs.id).toBe('pg_paragraph01');
    expect(moved.firstChild!.marks[0]!.attrs.id).toBe('st_aaaaaaaa0001');
  });

  it('un déplacement s’annule avec undo', () => {
    const t = essay();
    t.run(moveSection('sc_section0002', 'sc_section0001'));
    t.run(undo);
    expect(shape(t)).toEqual([
      ['Intro', '01', '02'],
      ['Corps', '03'],
    ]);
  });

  it('refuse un déplacement vers une cible inconnue', () => {
    const t = essay();
    expect(t.run(moveSection('sc_inconnue001', null))).toBe(false);
    expect(t.run(moveParagraph('pg_paragraph01', 'sc_inconnue001', null, t.newId))).toBe(false);
  });
});

describe('stepTarget (raccourcis clavier)', () => {
  const outline = () => outlineOf(essay().state.doc);

  it('monte et descend une section', () => {
    expect(stepTarget(outline(), { kind: 'section', id: 'sc_section0002' }, 'up')).toEqual({
      kind: 'section',
      id: 'sc_section0002',
      beforeId: 'sc_section0001',
    });
    expect(stepTarget(outline(), { kind: 'section', id: 'sc_section0001' }, 'down')).toEqual({
      kind: 'section',
      id: 'sc_section0001',
      beforeId: null,
    });
    expect(stepTarget(outline(), { kind: 'section', id: 'sc_section0001' }, 'up')).toBeNull();
  });

  it('fait passer un paragraphe d’une section à l’autre aux extrémités', () => {
    const o = outline();
    expect(stepTarget(o, { kind: 'paragraph', id: 'pg_paragraph02' }, 'down')).toEqual({
      kind: 'paragraph',
      id: 'pg_paragraph02',
      sectionId: 'sc_section0002',
      beforeId: 'pg_paragraph03',
    });
    expect(stepTarget(o, { kind: 'paragraph', id: 'pg_paragraph03' }, 'up')).toEqual({
      kind: 'paragraph',
      id: 'pg_paragraph03',
      sectionId: 'sc_section0001',
      beforeId: null,
    });
    expect(stepTarget(o, { kind: 'paragraph', id: 'pg_paragraph01' }, 'up')).toBeNull();
    expect(stepTarget(o, { kind: 'paragraph', id: 'pg_paragraph03' }, 'down')).toBeNull();
  });

  it('appliqué en boucle, descend un paragraphe jusqu’au bout sans erreur', () => {
    const t = essay();
    let target = stepTarget(
      outlineOf(t.state.doc),
      { kind: 'paragraph', id: 'pg_paragraph01' },
      'down',
    );
    let steps = 0;
    while (target) {
      expect(t.run(applyMove(target, t.newId))).toBe(true);
      target = stepTarget(
        outlineOf(t.state.doc),
        { kind: 'paragraph', id: 'pg_paragraph01' },
        'down',
      );
      steps++;
    }
    expect(steps).toBe(3);
    expect(shape(t)).toEqual([
      ['Intro', '02'],
      ['Corps', '03', '01'],
    ]);
  });
});

describe('addSection et blockTextStart', () => {
  it('ajoute une section à la fin avec le curseur dans son titre', () => {
    const t = essay();
    t.run(addSection(t.newId));
    expect(shape(t)).toHaveLength(3);
    expect(t.state.selection.$from.parent.type.name).toBe('sectionTitle');
    expect(t.state.selection.$from.index(0)).toBe(2);
  });

  it('donne la position du texte d’un titre ou d’un paragraphe', () => {
    const t = essay();
    const pos = blockTextStart(t.state, { kind: 'paragraph', id: 'pg_paragraph03' })!;
    expect(t.state.doc.resolve(pos).parent.textContent).toBe('Troisième.');
    const sentencePos = blockTextStart(t.state, { kind: 'sentence', id: 'st_aaaaaaaa0002' })!;
    expect(t.state.doc.textBetween(sentencePos, sentencePos + 5)).toBe('Suite');
    expect(blockTextStart(t.state, { kind: 'sentence', id: 'st_inconnue01' })).toBeNull();
    const titlePos = blockTextStart(t.state, { kind: 'section', id: 'sc_section0002' })!;
    expect(t.state.doc.resolve(titlePos).parent.textContent).toBe('Corps');
  });
});
