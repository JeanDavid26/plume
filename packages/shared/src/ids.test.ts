import { describe, expect, it } from 'vitest';
import { ID_PATTERN, firstVariantId, newId } from './ids.js';
import { SentenceId, VariantId } from './schemas/common.js';

describe('ids', () => {
  it('génère des IDs préfixés, valides et uniques', () => {
    const ids = Array.from({ length: 1000 }, () => newId('sentence'));
    for (const id of ids) {
      expect(id).toMatch(/^st_[A-Za-z0-9]{12}$/);
      expect(ID_PATTERN.test(id)).toBe(true);
      expect(SentenceId.safeParse(id).success).toBe(true);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('dérive l’ID de la première variante de celui de la phrase', () => {
    const v = firstVariantId('st_AbCdEf123456');
    expect(v).toBe('vr_AbCdEf123456');
    expect(VariantId.safeParse(v).success).toBe(true);
  });
});
