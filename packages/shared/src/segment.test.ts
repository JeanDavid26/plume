import { describe, expect, it } from 'vitest';
import { splitSegments, segmentSentences } from './segment.js';

const texts = (t: string) => segmentSentences(t, 'fr').map((s) => s.text);

describe('segmentSentences', () => {
  it('découpe sur la ponctuation finale en gardant les espaces de fin', () => {
    expect(texts('Le chat dort. Le chien court ! Et toi ?')).toEqual([
      'Le chat dort. ',
      'Le chien court ! ',
      'Et toi ?',
    ]);
  });

  it('accepte une dernière phrase sans ponctuation', () => {
    expect(texts('Première phrase. Deuxième en cours')).toEqual([
      'Première phrase. ',
      'Deuxième en cours',
    ]);
  });

  it('gère points de suspension et guillemets', () => {
    expect(texts('Il hésita… Puis il dit « non. » Fin.')).toEqual([
      'Il hésita… ',
      'Puis il dit « non. » ',
      'Fin.',
    ]);
  });

  it('ne coupe pas après des points de suspension suivis d’une minuscule', () => {
    expect(texts('Il hésita… puis repartit. Fin.')).toEqual(['Il hésita… puis repartit. ', 'Fin.']);
  });

  it('rattache le guillemet fermant précédé d’une espace insécable', () => {
    expect(texts('Il dit «\u00a0non.\u00a0» Puis il partit.')).toEqual([
      'Il dit «\u00a0non.\u00a0» ',
      'Puis il partit.',
    ]);
  });

  it('renvoie une liste vide pour un texte vide', () => {
    expect(segmentSentences('')).toEqual([]);
  });

  it('rattache les espaces de tête au premier segment', () => {
    const segs = segmentSentences('  Bonjour. Salut.', 'fr');
    expect(segs.map((s) => s.text)).toEqual(['  Bonjour. ', 'Salut.']);
    expect(segs[0]!.from).toBe(0);
  });

  it('produit un seul segment pour un texte fait d’espaces', () => {
    expect(texts('   ')).toEqual(['   ']);
  });

  it('couvre exactement le texte, sans trou ni chevauchement', () => {
    const t = 'A b c.  D e f?\tG h!  ';
    const segs = segmentSentences(t, 'fr');
    expect(segs.map((s) => s.text).join('')).toBe(t);
    segs.forEach((s, i) => {
      expect(t.slice(s.from, s.to)).toBe(s.text);
      if (i > 0) expect(s.from).toBe(segs[i - 1]!.to);
    });
  });
});

describe('splitSegments', () => {
  it('coupe aux bornes intérieures et redonne le texte', () => {
    const text = 'Le chat dort. il court.';
    const out = splitSegments(segmentSentences(text, 'fr'), [14, 0, 23, 99]);
    expect(out.map((s) => s.text)).toEqual(['Le chat dort. ', 'il court.']);
    expect(out.map((s) => s.text).join('')).toBe(text);
    expect(out[1]).toMatchObject({ from: 14, to: 23 });
  });
});
