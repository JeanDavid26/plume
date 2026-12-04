import { describe, expect, it } from 'vitest';
import { paragraphsOf } from './doc-utils.js';
import { content, createTestState } from './testing/editor-state.js';
import { insertParagraph, nearestSlot, slotTarget, type DropSlot } from './block-handles.js';

const essay = () =>
  createTestState(
    content(
      {
        id: 'sc_section0001',
        title: 'Un',
        paragraphs: [
          ['pg_paragraph01', [['st_aaaaaaaa0001', 'A.']]],
          ['pg_paragraph02', [['st_bbbbbbbb0001', 'B.']]],
        ],
      },
      {
        id: 'sc_section0002',
        title: 'Deux',
        paragraphs: [['pg_paragraph03', [['st_cccccccc0001', 'C.']]]],
      },
    ),
  );

const order = {
  sections: ['sc_section0001', 'sc_section0002'],
  paragraphsOf: (id: string) =>
    id === 'sc_section0001' ? ['pg_paragraph01', 'pg_paragraph02'] : ['pg_paragraph03'],
};

describe('« + » : nouveau paragraphe', () => {
  it('après le paragraphe survolé, curseur dedans', () => {
    const t = essay();
    expect(t.run(insertParagraph('sc_section0001', 'pg_paragraph01', t.newId))).toBe(true);
    const ids = paragraphsOf(t.state.doc).map((p) => p.id);
    expect(ids).toHaveLength(4);
    expect(ids[0]).toBe('pg_paragraph01');
    expect(ids[2]).toBe('pg_paragraph02');
    expect(t.state.selection.$from.parent.attrs.id).toBe(ids[1]);
    expect(t.state.selection.$from.parent.content.size).toBe(0);
  });

  it('depuis un titre : en tête de section', () => {
    const t = essay();
    t.run(insertParagraph('sc_section0002', null, t.newId));
    const ids = paragraphsOf(t.state.doc).map((p) => p.id);
    expect(ids[3]).toBe('pg_paragraph03');
    expect(ids[2]).not.toBe('pg_paragraph02');
  });

  it('refuse une section ou un paragraphe inconnus', () => {
    const t = essay();
    expect(t.run(insertParagraph('sc_inconnue0001', null, t.newId))).toBe(false);
    expect(t.run(insertParagraph('sc_section0001', 'pg_inconnu0001', t.newId))).toBe(false);
  });
});

describe('dépôt d’un bloc glissé', () => {
  it('choisit l’emplacement le plus proche du pointeur', () => {
    const slots = [{ y: 100 }, { y: 200 }, { y: 300 }];
    expect(nearestSlot(slots, 180)).toBe(slots[1]);
    expect(nearestSlot([], 10)).toBeNull();
  });

  it('paragraphe : vers une autre section, ou rien s’il reste à sa place', () => {
    const p = { kind: 'paragraph', id: 'pg_paragraph01' } as const;
    const slot = (sectionId: string, beforeId: string | null): DropSlot => ({
      kind: 'paragraph',
      sectionId,
      beforeId,
      y: 0,
    });
    expect(slotTarget(p, slot('sc_section0002', null), order)).toEqual({
      kind: 'paragraph',
      id: 'pg_paragraph01',
      sectionId: 'sc_section0002',
      beforeId: null,
    });
    expect(slotTarget(p, slot('sc_section0001', 'pg_paragraph01'), order)).toBeNull();
    expect(slotTarget(p, slot('sc_section0001', 'pg_paragraph02'), order)).toBeNull();
    expect(slotTarget(p, slot('sc_section0001', null), order)).toMatchObject({ beforeId: null });
  });

  it('section : avant une autre, ou rien juste avant ou après elle-même', () => {
    const s = { kind: 'section', id: 'sc_section0002' } as const;
    const slot = (beforeId: string | null): DropSlot => ({ kind: 'section', beforeId, y: 0 });
    expect(slotTarget(s, slot('sc_section0001'), order)).toEqual({
      kind: 'section',
      id: 'sc_section0002',
      beforeId: 'sc_section0001',
    });
    expect(slotTarget(s, slot('sc_section0002'), order)).toBeNull();
    expect(slotTarget(s, slot(null), order)).toBeNull();
  });
});
