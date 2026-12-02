import { describe, expect, it } from 'vitest';
import { GUIDE_STEPS } from './content.js';

describe('guide', () => {
  it('suit l’ordre de la méthode, avec des étapes uniques', () => {
    expect(GUIDE_STEPS.map((s) => s.id)).toEqual([
      'cadrage',
      'outline',
      'produce',
      'rewrite',
      'reorder',
      'relecture',
    ]);
  });

  it('donne une question de sortie à chaque étape d’écriture', () => {
    for (const step of GUIDE_STEPS.filter((s) => s.id !== 'relecture')) {
      expect(step.question, step.id).toBeTruthy();
      expect(step.rules.length, step.id).toBeGreaterThan(0);
    }
  });
});
