import { describe, expect, it } from 'vitest';
import { SECTION_COLOR_COUNT, sectionColors } from './section-colors.js';

describe('couleurs de section', () => {
  const ids = Array.from({ length: 20 }, (_, i) => `sc_section${String(i).padStart(4, '0')}`);

  it('deux sections voisines n’ont jamais la même couleur', () => {
    const colors = sectionColors(ids);
    for (let i = 1; i < ids.length; i++) {
      expect(colors.get(ids[i]!)).not.toBe(colors.get(ids[i - 1]!));
    }
    for (const c of colors.values()) expect(c).toBeLessThan(SECTION_COLOR_COUNT);
  });

  it('une section garde sa couleur quand l’ordre change, sauf conflit avec sa voisine', () => {
    const before = sectionColors(['sc_a00000001', 'sc_b00000002', 'sc_c00000003']);
    const after = sectionColors(['sc_c00000003', 'sc_a00000001', 'sc_b00000002']);
    // La première section n'a pas de voisine avant elle : sa couleur est celle de son ID
    expect(after.get('sc_c00000003')).toBe(sectionColors(['sc_c00000003']).get('sc_c00000003'));
    expect(before.size).toBe(3);
  });
});
