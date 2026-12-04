import { describe, expect, it } from 'vitest';
import { runsForActivation, SentenceVariants } from './variants.svelte.js';

const text = (t: string) => [{ text: t, marks: [] as never[] }];
const S = 'st_aaaaaaaa0001';

describe('SentenceVariants', () => {
  it('une phrase sans variantes enregistrées a une variante implicite : le texte actuel', () => {
    const v = new SentenceVariants();
    const view = v.view(S, text('Texte actuel. '));
    expect(view.activeVariantId).toBe('vr_aaaaaaaa0001');
    expect(view.variants.map((x) => x.runs)).toEqual([text('Texte actuel. ')]);
    expect(v.count(S)).toBe(1);
  });

  it('ajoute une variante et renvoie l’opération correspondante', () => {
    const v = new SentenceVariants();
    const { variant, ops } = v.add(S, text('Original. '), text('Autre version.'));
    expect(ops).toEqual([{ type: 'addVariant', sentenceId: S, variant }]);
    expect(v.count(S)).toBe(2);
    expect(v.view(S, text('Original. ')).variants.map((x) => x.runs)).toEqual([
      text('Original. '),
      text('Autre version.'),
    ]);
  });

  it('supprime une variante inactive, jamais l’active', () => {
    const v = new SentenceVariants();
    const { variant } = v.add(S, text('Original. '), text('Autre.'));
    expect(v.remove(S, 'vr_aaaaaaaa0001')).toEqual([]);
    expect(v.remove(S, variant.id)).toEqual([
      { type: 'deleteVariant', sentenceId: S, variantId: variant.id },
    ]);
    expect(v.count(S)).toBe(1);
    expect(v.remove(S, variant.id)).toEqual([]);
  });

  it('modifie une variante inactive, jamais l’active', () => {
    const v = new SentenceVariants();
    const { variant } = v.add(S, text('Original. '));
    expect(v.update(S, variant.id, text('Réécrite.'))).toEqual([
      { type: 'updateVariant', sentenceId: S, variantId: variant.id, runs: text('Réécrite.') },
    ]);
    expect(v.update(S, 'vr_aaaaaaaa0001', text('x'))).toEqual([]);
  });

  it('active une variante : l’ancienne garde le texte de l’éditeur, la nouvelle remplace la phrase', () => {
    const v = new SentenceVariants();
    const { variant } = v.add(S, text('Original. '), text('Réécrite.'));
    const result = v.activate(S, variant.id, text('Original retouché. '))!;
    expect(result.ops).toEqual([{ type: 'activateVariant', sentenceId: S, variantId: variant.id }]);
    // Espace de fin repris de la phrase actuelle
    expect(result.runs).toEqual(text('Réécrite. '));
    const view = v.view(S, text('Réécrite. '));
    expect(view.activeVariantId).toBe(variant.id);
    expect(view.variants[0]!.runs).toEqual(text('Original retouché. '));
    // Re-choisir la variante déjà active : rien à faire
    expect(v.activate(S, variant.id, text('Réécrite. '))).toBeNull();
  });
});

describe('runsForActivation', () => {
  it('garde la mise en forme et remplace les espaces de fin', () => {
    expect(
      runsForActivation(
        [
          { text: 'Très ', marks: [] },
          { text: 'bien', marks: ['italic'] },
          { text: '.  ', marks: [] },
        ],
        'Ancienne phrase. ',
      ),
    ).toEqual([
      { text: 'Très ', marks: [] },
      { text: 'bien', marks: ['italic'] },
      { text: '. ', marks: [] },
    ]);
    expect(runsForActivation(text('Fin.'), 'Dernière phrase.')).toEqual(text('Fin.'));
  });
});
