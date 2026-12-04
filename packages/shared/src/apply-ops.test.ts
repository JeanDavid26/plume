import { describe, expect, it } from 'vitest';
import { applyOps } from './apply-ops.js';
import { checkEssayInvariants, createEssay, paragraphText, sentenceText } from './essay.js';
import { textToRuns } from './runs.js';
import { Essay, type EssayOp } from './schemas/index.js';
import { sequentialIds } from './test-utils.js';

const t0 = '2026-12-02T10:00:00.000Z';
const t1 = '2026-12-02T10:05:00.000Z';

/** Essai de départ : section sc_test0001 avec le paragraphe pg_test0002 contenant deux phrases. */
function baseEssay(): Essay {
  const essay = createEssay({
    id: 'es_test0000',
    ownerId: 'me',
    title: 'Titre',
    now: t0,
    newId: sequentialIds(),
  });
  return applyOps(
    essay,
    [
      {
        type: 'setParagraph',
        paragraphId: 'pg_test0002',
        sentences: [
          { id: 'st_aaaa0001', runs: textToRuns('Le chat dort. ') },
          { id: 'st_bbbb0001', runs: textToRuns('Le chien court.') },
        ],
      },
    ],
    t0,
  );
}

function apply(essay: Essay, ops: EssayOp[]) {
  const next = applyOps(essay, ops, t1);
  expect(Essay.safeParse(next).success).toBe(true);
  expect(checkEssayInvariants(next)).toEqual([]);
  return next;
}

const firstParagraph = (e: Essay) => e.sections[0]!.paragraphs[0]!;

describe('applyOps', () => {
  it('ne modifie pas l’essai reçu et met à jour updatedAt', () => {
    const essay = baseEssay();
    const snapshot = structuredClone(essay);
    const next = apply(essay, [{ type: 'setTitle', title: 'Autre titre' }]);
    expect(essay).toEqual(snapshot);
    expect(next.title).toBe('Autre titre');
    expect(next.updatedAt).toBe(t1);
  });

  it('setParagraph crée les phrases avec une variante déterministe', () => {
    const p = firstParagraph(baseEssay());
    expect(p.sentences.map((s) => [s.id, s.activeVariantId, s.variants.length])).toEqual([
      ['st_aaaa0001', 'vr_aaaa0001', 1],
      ['st_bbbb0001', 'vr_bbbb0001', 1],
    ]);
    expect(paragraphText(p)).toBe('Le chat dort. Le chien court.');
  });

  it('setParagraph modifie le texte de la variante active sans toucher aux autres', () => {
    const essay = apply(baseEssay(), [
      {
        type: 'addVariant',
        sentenceId: 'st_aaaa0001',
        variant: { id: 'vr_alt00001', runs: textToRuns('Le chat somnole. '), createdAt: t1 },
      },
    ]);
    const next = apply(essay, [
      {
        type: 'setParagraph',
        paragraphId: 'pg_test0002',
        sentences: [
          { id: 'st_aaaa0001', runs: [{ text: 'Le gros chat dort. ', marks: [] }] },
          { id: 'st_bbbb0001', runs: textToRuns('Le chien court.') },
        ],
      },
    ]);
    const s = firstParagraph(next).sentences[0]!;
    expect(sentenceText(s)).toBe('Le gros chat dort. ');
    expect(s.variants.map((v) => v.id)).toEqual(['vr_aaaa0001', 'vr_alt00001']);
    expect(s.variants[1]!.runs).toEqual(textToRuns('Le chat somnole. '));
  });

  it('setParagraph sans une phrase la retire du paragraphe', () => {
    const next = apply(baseEssay(), [
      {
        type: 'setParagraph',
        paragraphId: 'pg_test0002',
        sentences: [{ id: 'st_bbbb0001', runs: textToRuns('Le chien court.') }],
      },
    ]);
    expect(firstParagraph(next).sentences.map((s) => s.id)).toEqual(['st_bbbb0001']);
  });

  it('une phrase déplacée vers un autre paragraphe garde ses variantes, quel que soit l’ordre des ops', () => {
    const withVariant = apply(baseEssay(), [
      {
        type: 'addVariant',
        sentenceId: 'st_aaaa0001',
        variant: { id: 'vr_alt00001', runs: textToRuns('Le chat somnole. '), createdAt: t1 },
      },
      {
        type: 'setStructure',
        sections: [{ id: 'sc_test0001', title: '', paragraphIds: ['pg_test0002', 'pg_new00001'] }],
      },
    ]);
    const moveOps: EssayOp[] = [
      {
        type: 'setParagraph',
        paragraphId: 'pg_test0002',
        sentences: [{ id: 'st_bbbb0001', runs: textToRuns('Le chien court.') }],
      },
      {
        type: 'setParagraph',
        paragraphId: 'pg_new00001',
        sentences: [{ id: 'st_aaaa0001', runs: textToRuns('Le chat dort. ') }],
      },
    ];
    for (const ops of [moveOps, [...moveOps].reverse()]) {
      const next = apply(withVariant, ops);
      const moved = next.sections[0]!.paragraphs[1]!.sentences[0]!;
      expect(moved.id).toBe('st_aaaa0001');
      expect(moved.variants.map((v) => v.id)).toEqual(['vr_aaaa0001', 'vr_alt00001']);
      expect(firstParagraph(next).sentences.map((s) => s.id)).toEqual(['st_bbbb0001']);
    }
  });

  it('setStructure réordonne, crée et supprime sections et paragraphes', () => {
    const next = apply(baseEssay(), [
      {
        type: 'setStructure',
        sections: [
          { id: 'sc_new00001', title: 'Partie 1', paragraphIds: ['pg_new00001'] },
          { id: 'sc_test0001', title: 'Partie 2', paragraphIds: ['pg_test0002'] },
        ],
      },
    ]);
    expect(next.sections.map((s) => [s.id, s.title, s.paragraphs.map((p) => p.id)])).toEqual([
      ['sc_new00001', 'Partie 1', ['pg_new00001']],
      ['sc_test0001', 'Partie 2', ['pg_test0002']],
    ]);
    expect(next.sections[1]!.paragraphs[0]!.sentences).toHaveLength(2);

    const removed = apply(next, [
      {
        type: 'setStructure',
        sections: [{ id: 'sc_test0001', title: 'Partie 2', paragraphIds: [] }],
      },
    ]);
    expect(removed.sections.map((s) => [s.id, s.paragraphs.length])).toEqual([['sc_test0001', 0]]);
  });

  it('setStructure ignore les IDs en double', () => {
    const next = apply(baseEssay(), [
      {
        type: 'setStructure',
        sections: [
          { id: 'sc_test0001', title: '', paragraphIds: ['pg_test0002', 'pg_test0002'] },
          { id: 'sc_test0001', title: 'doublon', paragraphIds: [] },
        ],
      },
    ]);
    expect(next.sections).toHaveLength(1);
    expect(next.sections[0]!.paragraphs).toHaveLength(1);
  });

  it('addVariant, updateVariant et activateVariant gèrent les variantes d’une phrase', () => {
    const next = apply(baseEssay(), [
      {
        type: 'addVariant',
        sentenceId: 'st_aaaa0001',
        variant: { id: 'vr_alt00001', runs: textToRuns('Le chat somnole. '), createdAt: t1 },
      },
      {
        type: 'updateVariant',
        sentenceId: 'st_aaaa0001',
        variantId: 'vr_alt00001',
        runs: [
          { text: 'Le chat ', marks: [] },
          { text: 'somnole', marks: ['italic'] },
          { text: '. ', marks: [] },
        ],
      },
      { type: 'activateVariant', sentenceId: 'st_aaaa0001', variantId: 'vr_alt00001' },
    ]);
    const s = firstParagraph(next).sentences[0]!;
    expect(s.activeVariantId).toBe('vr_alt00001');
    expect(sentenceText(s)).toBe('Le chat somnole. ');
    expect(s.variants[1]!.runs[1]).toEqual({ text: 'somnole', marks: ['italic'] });
  });

  it('deleteVariant supprime une variante inactive, jamais l’active', () => {
    const next = apply(baseEssay(), [
      {
        type: 'addVariant',
        sentenceId: 'st_aaaa0001',
        variant: { id: 'vr_alt00001', runs: textToRuns('Autre. '), createdAt: t1 },
      },
      { type: 'deleteVariant', sentenceId: 'st_aaaa0001', variantId: 'vr_alt00001' },
    ]);
    const s = firstParagraph(next).sentences[0]!;
    expect(s.variants.map((v) => v.id)).toEqual([s.activeVariantId]);
    const same = apply(next, [
      { type: 'deleteVariant', sentenceId: 'st_aaaa0001', variantId: s.activeVariantId },
    ]);
    expect(firstParagraph(same).sentences[0]!.variants).toHaveLength(1);
  });

  it('ignore les opérations qui visent un élément absent', () => {
    const essay = baseEssay();
    const next = apply(essay, [
      { type: 'setParagraph', paragraphId: 'pg_absent001', sentences: [] },
      {
        type: 'addVariant',
        sentenceId: 'st_absent001',
        variant: { id: 'vr_x0000001', runs: [], createdAt: t1 },
      },
      { type: 'activateVariant', sentenceId: 'st_aaaa0001', variantId: 'vr_absent001' },
    ]);
    expect(next.sections).toEqual(essay.sections);
  });

  it('n’ajoute pas deux fois la même variante (rejeu idempotent)', () => {
    const op: EssayOp = {
      type: 'addVariant',
      sentenceId: 'st_aaaa0001',
      variant: { id: 'vr_alt00001', runs: textToRuns('Bis. '), createdAt: t1 },
    };
    const next = apply(apply(baseEssay(), [op]), [op]);
    expect(firstParagraph(next).sentences[0]!.variants).toHaveLength(2);
  });

  it('saveForLater ne touche pas à l’essai (la note est gérée par l’API)', () => {
    const essay = baseEssay();
    const next = apply(essay, [
      {
        type: 'saveForLater',
        note: {
          id: 'nt_test0001',
          ownerId: 'me',
          essayId: essay.id,
          target: { kind: 'essay', id: essay.id },
          body: 'Le chat dort.',
          origin: { type: 'savedForLater', fromKind: 'sentence', fromId: 'st_aaaa0001' },
          createdAt: t1,
          updatedAt: t1,
        },
      },
    ]);
    expect(next.sections).toEqual(essay.sections);
  });
});
