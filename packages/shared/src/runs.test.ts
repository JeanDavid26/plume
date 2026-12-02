import { describe, expect, it } from 'vitest';
import { countWords, normalizeRuns, runsEqual, runsToText, sliceRuns } from './runs.js';

describe('runs', () => {
  it('normalise : retire les vides, trie les marques, fusionne les voisins', () => {
    expect(
      normalizeRuns([
        { text: 'Le ', marks: [] },
        { text: '', marks: ['bold'] },
        { text: 'chat', marks: ['italic', 'bold', 'bold'] },
        { text: ' noir', marks: ['bold', 'italic'] },
      ]),
    ).toEqual([
      { text: 'Le ', marks: [] },
      { text: 'chat noir', marks: ['bold', 'italic'] },
    ]);
  });

  it('découpe sur un intervalle de caractères', () => {
    const runs = [
      { text: 'Le ', marks: [] },
      { text: 'chat', marks: ['italic' as const] },
      { text: ' dort.', marks: [] },
    ];
    expect(sliceRuns(runs, 1, 5)).toEqual([
      { text: 'e ', marks: [] },
      { text: 'ch', marks: ['italic'] },
    ]);
    expect(runsToText(sliceRuns(runs, 0, 100))).toBe('Le chat dort.');
  });

  it('compare des runs après normalisation', () => {
    expect(
      runsEqual(
        [
          { text: 'a', marks: ['bold'] },
          { text: 'b', marks: ['bold'] },
        ],
        [{ text: 'ab', marks: ['bold'] }],
      ),
    ).toBe(true);
    expect(runsEqual([{ text: 'a', marks: [] }], [{ text: 'a', marks: ['bold'] }])).toBe(false);
  });

  it('compte les mots', () => {
    expect(countWords('L’écriture ralentit la pensée. Et c’est bien !')).toBe(7);
    expect(countWords('')).toBe(0);
  });
});
