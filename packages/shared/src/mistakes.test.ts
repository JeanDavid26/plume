import { describe, expect, it } from 'vitest';
import { MistakeCategory, MistakeId, UpsertMistakeRequest } from './schemas/index.js';
import { STARTER_MISTAKES } from './mistakes.js';

describe('carnet de départ', () => {
  it('contient des entrées valides, aux IDs uniques', () => {
    for (const { id, ...entry } of STARTER_MISTAKES) {
      expect(MistakeId.safeParse(id).success, id).toBe(true);
      expect(UpsertMistakeRequest.safeParse(entry).success, id).toBe(true);
    }
    expect(new Set(STARTER_MISTAKES.map((m) => m.id)).size).toBe(STARTER_MISTAKES.length);
  });
});

describe('UpsertMistakeRequest', () => {
  const valid = {
    category: 'negation',
    example: 'je sais pas',
    correction: 'je ne sais pas',
    rule: '',
    status: 'active',
  };

  it('accepte une entrée sans essai d’origine', () => {
    expect(UpsertMistakeRequest.parse(valid)).toEqual(valid);
  });

  it('refuse une catégorie inconnue ou un exemple vide', () => {
    expect(MistakeCategory.safeParse('style').success).toBe(false);
    expect(UpsertMistakeRequest.safeParse({ ...valid, example: '   ' }).success).toBe(false);
  });
});
