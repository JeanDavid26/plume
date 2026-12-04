import { describe, expect, it } from 'vitest';
import type { OutlineSection } from '../editor/outline.js';
import { dropTarget } from './drop.js';

const p = (id: string) => ({ id, summary: id, runs: [], empty: false });
const outline: OutlineSection[] = [
  { id: 'S1', title: 'Un', paragraphs: [p('A'), p('B'), p('C')] },
  { id: 'S2', title: 'Deux', paragraphs: [p('D')] },
  { id: 'S3', title: 'Trois', paragraphs: [p('E')] },
];

describe('dropTarget', () => {
  it('section déposée avant ou après une autre', () => {
    expect(
      dropTarget(
        outline,
        { kind: 'section', id: 'S3' },
        { on: 'section', id: 'S1', position: 'before' },
      ),
    ).toEqual({ kind: 'section', id: 'S3', beforeId: 'S1' });
    expect(
      dropTarget(
        outline,
        { kind: 'section', id: 'S1' },
        { on: 'section', id: 'S2', position: 'after' },
      ),
    ).toEqual({ kind: 'section', id: 'S1', beforeId: 'S3' });
    expect(
      dropTarget(
        outline,
        { kind: 'section', id: 'S1' },
        { on: 'section', id: 'S3', position: 'after' },
      ),
    ).toEqual({ kind: 'section', id: 'S1', beforeId: null });
  });

  it('ignore une section déposée sur elle-même ou sur un paragraphe', () => {
    expect(
      dropTarget(
        outline,
        { kind: 'section', id: 'S1' },
        { on: 'section', id: 'S1', position: 'after' },
      ),
    ).toBeNull();
    expect(
      dropTarget(
        outline,
        { kind: 'section', id: 'S1' },
        { on: 'paragraph', id: 'D', position: 'after' },
      ),
    ).toBeNull();
  });

  it('paragraphe déposé avant ou après un autre, en sautant sa propre place', () => {
    expect(
      dropTarget(
        outline,
        { kind: 'paragraph', id: 'C' },
        { on: 'paragraph', id: 'A', position: 'before' },
      ),
    ).toEqual({ kind: 'paragraph', id: 'C', sectionId: 'S1', beforeId: 'A' });
    // A après B : avant C
    expect(
      dropTarget(
        outline,
        { kind: 'paragraph', id: 'A' },
        { on: 'paragraph', id: 'B', position: 'after' },
      ),
    ).toEqual({ kind: 'paragraph', id: 'A', sectionId: 'S1', beforeId: 'C' });
    // B après A : B est juste après A, l'élément suivant (hors B) est C
    expect(
      dropTarget(
        outline,
        { kind: 'paragraph', id: 'B' },
        { on: 'paragraph', id: 'A', position: 'after' },
      ),
    ).toEqual({ kind: 'paragraph', id: 'B', sectionId: 'S1', beforeId: 'C' });
    expect(
      dropTarget(
        outline,
        { kind: 'paragraph', id: 'A' },
        { on: 'paragraph', id: 'D', position: 'after' },
      ),
    ).toEqual({ kind: 'paragraph', id: 'A', sectionId: 'S2', beforeId: null });
  });

  it('paragraphe déposé sur un en-tête de section : en tête de cette section', () => {
    expect(
      dropTarget(
        outline,
        { kind: 'paragraph', id: 'A' },
        { on: 'section', id: 'S2', position: 'inside' },
      ),
    ).toEqual({ kind: 'paragraph', id: 'A', sectionId: 'S2', beforeId: 'D' });
    expect(
      dropTarget(
        outline,
        { kind: 'paragraph', id: 'E' },
        { on: 'section', id: 'S3', position: 'inside' },
      ),
    ).toEqual({ kind: 'paragraph', id: 'E', sectionId: 'S3', beforeId: null });
  });
});
