import { describe, expect, it } from 'vitest';
import { TextSelection } from '@tiptap/pm/state';
import { cursorContext, targetText } from './context.js';
import { content, createTestState } from './testing/editor-state.js';

const essay = () =>
  createTestState(
    content({
      id: 'sc_section0001',
      title: 'Introduction',
      paragraphs: [
        [
          'pg_paragraph01',
          [
            ['st_aaaaaaaa0001', 'Le chat dort. '],
            ['st_bbbbbbbb0001', 'Le chien court.'],
          ],
        ],
      ],
    }),
  );

describe('cursorContext', () => {
  it('donne section, paragraphe et phrase sous le curseur', () => {
    expect(cursorContext(essay().cursorAt('chien').state)).toEqual({
      sectionId: 'sc_section0001',
      paragraphId: 'pg_paragraph01',
      sentenceId: 'st_bbbbbbbb0001',
    });
  });

  it('en fin de phrase, garde la phrase qui précède le curseur', () => {
    expect(cursorContext(essay().cursorAt('dort. ').state).sentenceId).toBe('st_aaaaaaaa0001');
  });

  it('en début de paragraphe, prend la première phrase', () => {
    expect(cursorContext(essay().cursorAt('Le chat', { before: true }).state).sentenceId).toBe(
      'st_aaaaaaaa0001',
    );
  });

  it('une sélection donne la phrase qui la commence', () => {
    const t = essay().cursorAt('Le chien', { before: true });
    const from = t.state.selection.from;
    t.apply(t.state.tr.setSelection(TextSelection.create(t.state.doc, from, from + 8)));
    expect(cursorContext(t.state).sentenceId).toBe('st_bbbbbbbb0001');
  });

  it('dans un titre : la section seulement', () => {
    expect(cursorContext(essay().cursorAt('Intro').state)).toEqual({
      sectionId: 'sc_section0001',
      paragraphId: null,
      sentenceId: null,
    });
  });
});

describe('targetText', () => {
  const doc = () => essay().state.doc;
  const meta = { id: 'es_abcdefgh0001', title: 'Mon essai' };

  it('donne le texte actuel de chaque type de cible', () => {
    expect(targetText(doc(), meta, { kind: 'sentence', id: 'st_bbbbbbbb0001' })).toBe(
      'Le chien court.',
    );
    expect(targetText(doc(), meta, { kind: 'paragraph', id: 'pg_paragraph01' })).toBe(
      'Le chat dort. Le chien court.',
    );
    expect(targetText(doc(), meta, { kind: 'section', id: 'sc_section0001' })).toBe('Introduction');
    expect(targetText(doc(), meta, { kind: 'essay', id: meta.id })).toBe('Mon essai');
  });

  it('undefined si la cible a disparu', () => {
    expect(targetText(doc(), meta, { kind: 'sentence', id: 'st_disparue01' })).toBeUndefined();
    expect(targetText(doc(), meta, { kind: 'section', id: 'sc_disparue01' })).toBeUndefined();
  });

  it('tronque les textes longs', () => {
    const long = createTestState(
      content({
        id: 'sc_section0001',
        paragraphs: [['pg_paragraph01', [['st_aaaaaaaa0001', 'mot '.repeat(200)]]]],
      }),
    );
    const text = targetText(long.state.doc, meta, { kind: 'paragraph', id: 'pg_paragraph01' })!;
    expect(text).toHaveLength(280);
    expect(text.endsWith('…')).toBe(true);
  });
});
