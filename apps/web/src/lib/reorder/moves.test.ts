import { describe, expect, it } from 'vitest';
import type { SentenceOutlineSection } from '../editor/outline.js';
import { reorderDropTarget, reorderStep } from './moves.js';

const s = (id: string) => ({ id, text: id });
const sections: SentenceOutlineSection[] = [
  {
    id: 'S1',
    title: 'Un',
    paragraphs: [
      { id: 'P1', sentences: [s('a'), s('b'), s('c')] },
      { id: 'P2', sentences: [s('d')] },
    ],
  },
  { id: 'S2', title: 'Deux', paragraphs: [{ id: 'P3', sentences: [s('e')] }] },
];

describe('reorderStep', () => {
  it('déplace une phrase dans son paragraphe', () => {
    expect(reorderStep(sections, { kind: 'sentence', id: 'b' }, 'up')).toEqual({
      kind: 'sentence',
      id: 'b',
      paragraphId: 'P1',
      beforeId: 'a',
    });
    expect(reorderStep(sections, { kind: 'sentence', id: 'a' }, 'down')).toEqual({
      kind: 'sentence',
      id: 'a',
      paragraphId: 'P1',
      beforeId: 'c',
    });
    expect(reorderStep(sections, { kind: 'sentence', id: 'b' }, 'down')).toEqual({
      kind: 'sentence',
      id: 'b',
      paragraphId: 'P1',
      beforeId: null,
    });
  });

  it('fait passer une phrase d’un paragraphe à l’autre, même entre sections', () => {
    expect(reorderStep(sections, { kind: 'sentence', id: 'c' }, 'down')).toEqual({
      kind: 'sentence',
      id: 'c',
      paragraphId: 'P2',
      beforeId: 'd',
    });
    expect(reorderStep(sections, { kind: 'sentence', id: 'e' }, 'up')).toEqual({
      kind: 'sentence',
      id: 'e',
      paragraphId: 'P2',
      beforeId: null,
    });
    expect(reorderStep(sections, { kind: 'sentence', id: 'a' }, 'up')).toBeNull();
    expect(reorderStep(sections, { kind: 'sentence', id: 'e' }, 'down')).toBeNull();
  });

  it('délègue paragraphes et sections aux déplacements de l’Outline', () => {
    expect(reorderStep(sections, { kind: 'paragraph', id: 'P2' }, 'up')).toEqual({
      kind: 'paragraph',
      id: 'P2',
      sectionId: 'S1',
      beforeId: 'P1',
    });
    expect(reorderStep(sections, { kind: 'section', id: 'S2' }, 'up')).toEqual({
      kind: 'section',
      id: 'S2',
      beforeId: 'S1',
    });
  });
});

describe('reorderDropTarget', () => {
  it('phrase déposée avant ou après une autre, en sautant sa propre place', () => {
    expect(
      reorderDropTarget(
        sections,
        { kind: 'sentence', id: 'c' },
        { on: 'sentence', id: 'a', position: 'before' },
      ),
    ).toEqual({ kind: 'sentence', id: 'c', paragraphId: 'P1', beforeId: 'a' });
    expect(
      reorderDropTarget(
        sections,
        { kind: 'sentence', id: 'a' },
        { on: 'sentence', id: 'b', position: 'after' },
      ),
    ).toEqual({ kind: 'sentence', id: 'a', paragraphId: 'P1', beforeId: 'c' });
    expect(
      reorderDropTarget(
        sections,
        { kind: 'sentence', id: 'a' },
        { on: 'sentence', id: 'e', position: 'after' },
      ),
    ).toEqual({ kind: 'sentence', id: 'a', paragraphId: 'P3', beforeId: null });
  });

  it('phrase déposée sur un paragraphe : à sa fin', () => {
    expect(
      reorderDropTarget(
        sections,
        { kind: 'sentence', id: 'a' },
        { on: 'paragraph', id: 'P2', position: 'inside' },
      ),
    ).toEqual({ kind: 'sentence', id: 'a', paragraphId: 'P2', beforeId: null });
  });

  it('paragraphes et sections suivent les règles de l’Outline', () => {
    expect(
      reorderDropTarget(
        sections,
        { kind: 'paragraph', id: 'P3' },
        { on: 'paragraph', id: 'P1', position: 'before' },
      ),
    ).toEqual({ kind: 'paragraph', id: 'P3', sectionId: 'S1', beforeId: 'P1' });
    expect(
      reorderDropTarget(
        sections,
        { kind: 'section', id: 'S2' },
        { on: 'section', id: 'S1', position: 'before' },
      ),
    ).toEqual({ kind: 'section', id: 'S2', beforeId: 'S1' });
  });

  it('ignore les dépôts sans effet ou incohérents', () => {
    expect(
      reorderDropTarget(
        sections,
        { kind: 'sentence', id: 'a' },
        { on: 'sentence', id: 'a', position: 'after' },
      ),
    ).toBeNull();
    expect(
      reorderDropTarget(
        sections,
        { kind: 'paragraph', id: 'P1' },
        { on: 'sentence', id: 'e', position: 'after' },
      ),
    ).toBeNull();
  });
});
