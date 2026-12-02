import { describe, expect, it } from 'vitest';
import { textSimilarity } from './similarity.js';

describe('textSimilarity', () => {
  it('vaut 1 pour des textes identiques à la casse et aux espaces près', () => {
    expect(textSimilarity('Le  chat dort. ', 'le chat dort.')).toBe(1);
  });

  it('vaut 0 pour des textes sans bigramme commun', () => {
    expect(textSimilarity('abc', 'xyz')).toBe(0);
  });

  it('est élevé pour une petite retouche et faible pour un texte différent', () => {
    const base = 'Écrire oblige à ralentir la pensée.';
    expect(textSimilarity(base, 'Écrire nous oblige à ralentir la pensée.')).toBeGreaterThan(0.8);
    expect(textSimilarity(base, 'Le chien court dans le jardin.')).toBeLessThan(0.3);
  });

  it('vaut 0 pour des textes vides', () => {
    expect(textSimilarity('', '')).toBe(0);
  });
});
