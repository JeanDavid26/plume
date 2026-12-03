import { describe, expect, it } from 'vitest';
import { applyOps } from './apply-ops.js';
import {
  checkEssayInvariants,
  collectIds,
  createEssay,
  duplicateEssay,
  isOrphanTarget,
  paragraphText,
  toEssaySummary,
} from './essay.js';
import { textToRuns } from './runs.js';
import { Essay, nextStage } from './schemas/essay.js';
import { sequentialIds } from './test-utils.js';

const now = '2026-12-02T10:00:00.000Z';

describe('essay', () => {
  const essay = applyOps(
    createEssay({ id: 'es_test0000', ownerId: 'me', title: 'Essai', now, newId: sequentialIds() }),
    [
      {
        type: 'setParagraph',
        paragraphId: 'pg_test0002',
        sentences: [{ id: 'st_aaaa0001', runs: textToRuns('Le chat dort profondément. ') }],
      },
    ],
    now,
  );

  it('crée un essai avec une section sans titre et un paragraphe vide', () => {
    const fresh = createEssay({ id: 'es_test0000', ownerId: 'me', now, newId: sequentialIds() });
    expect(fresh.ownerId).toBe('me');
    expect(fresh.title).toBe('');
    expect(fresh.sections).toEqual([
      { id: 'sc_test0001', title: '', paragraphs: [{ id: 'pg_test0002', sentences: [] }] },
    ]);
  });

  it('résume un essai avec son nombre de mots', () => {
    expect(toEssaySummary(essay)).toEqual({
      id: 'es_test0000',
      title: 'Essai',
      stage: 'cadrage',
      createdAt: now,
      updatedAt: now,
      wordCount: 4,
    });
  });

  it('passe à l’étape suivante, jusqu’à « terminé »', () => {
    expect(nextStage('cadrage')).toBe('outline');
    expect(nextStage('relecture')).toBe('done');
    expect(nextStage('done')).toBeNull();
  });

  it('lit au cadrage un essai enregistré sans étape', () => {
    const { stage: _stage, ...old } = essay;
    expect(Essay.parse(old).stage).toBe('cadrage');
  });

  it('collecte les IDs ciblables', () => {
    const ids = collectIds(essay);
    expect([...ids.sections]).toEqual(['sc_test0001']);
    expect([...ids.paragraphs]).toEqual(['pg_test0002']);
    expect([...ids.sentences]).toEqual(['st_aaaa0001']);
  });

  it('détecte les IDs en double et une variante active absente', () => {
    const broken = structuredClone(essay);
    const p = broken.sections[0]!.paragraphs[0]!;
    p.sentences.push(structuredClone(p.sentences[0]!));
    p.sentences[0]!.activeVariantId = 'vr_absent001';
    expect(checkEssayInvariants(broken)).toEqual([
      'variante active vr_absent001 absente de st_aaaa0001',
      'phrase st_aaaa0001 en double',
    ]);
  });
});

describe('duplicateEssay', () => {
  it('copie le contenu en régénérant tous les IDs', () => {
    const source = applyOps(
      createEssay({
        id: 'es_test0000',
        ownerId: 'me',
        title: 'Essai',
        now,
        newId: sequentialIds(),
      }),
      [
        {
          type: 'setParagraph',
          paragraphId: 'pg_test0002',
          sentences: [
            { id: 'st_aaaa0001', runs: textToRuns('Le chat dort. ') },
            { id: 'st_bbbb0001', runs: textToRuns('Le chien court.') },
          ],
        },
        {
          type: 'addVariant',
          sentenceId: 'st_aaaa0001',
          variant: { id: 'vr_alt00001', runs: textToRuns('Le chat somnole. '), createdAt: now },
        },
        { type: 'activateVariant', sentenceId: 'st_aaaa0001', variantId: 'vr_alt00001' },
      ],
      now,
    );

    const later = '2026-12-03T08:00:00.000Z';
    const ids = sequentialIds();
    const { essay: copy, idMap } = duplicateEssay(source, {
      id: 'es_copy0001',
      title: 'Essai (copie)',
      now: later,
      newId: (kind) => ids(kind).replace('test', 'copy'),
    });

    expect(copy.id).toBe('es_copy0001');
    expect(copy.title).toBe('Essai (copie)');
    expect(copy.createdAt).toBe(later);
    expect(checkEssayInvariants(copy)).toEqual([]);
    expect(paragraphText(copy.sections[0]!.paragraphs[0]!)).toBe(
      'Le chat somnole. Le chien court.',
    );

    // Aucun ID partagé avec la source
    const sourceIds = collectIds(source);
    const copyIds = collectIds(copy);
    for (const kind of ['sections', 'paragraphs', 'sentences'] as const) {
      for (const id of copyIds[kind]) expect(sourceIds[kind].has(id)).toBe(false);
    }

    // Variantes : la première suit la règle de dérivation, la variante active est conservée
    const s = copy.sections[0]!.paragraphs[0]!.sentences[0]!;
    expect(s.variants[0]!.id).toBe(`vr_${s.id.slice(3)}`);
    expect(s.activeVariantId).toBe(s.variants[1]!.id);
    expect(s.activeVariantId).not.toBe('vr_alt00001');

    expect(idMap.get('es_test0000')).toBe('es_copy0001');
    expect(idMap.get('st_aaaa0001')).toBe(s.id);
    expect(idMap.size).toBe(1 + 1 + 1 + 2);
  });
});

describe('isOrphanTarget', () => {
  it('vérifie l’existence de la cible selon son type', () => {
    const essay = createEssay({ id: 'es_test0000', ownerId: 'me', now, newId: sequentialIds() });
    const ids = collectIds(essay);
    expect(isOrphanTarget({ kind: 'essay', id: 'es_test0000' }, essay.id, ids)).toBe(false);
    expect(isOrphanTarget({ kind: 'section', id: 'sc_test0001' }, essay.id, ids)).toBe(false);
    expect(isOrphanTarget({ kind: 'paragraph', id: 'pg_test0002' }, essay.id, ids)).toBe(false);
    expect(isOrphanTarget({ kind: 'sentence', id: 'st_disparue01' }, essay.id, ids)).toBe(true);
    expect(isOrphanTarget({ kind: 'essay', id: 'es_autre00001' }, essay.id, ids)).toBe(true);
  });
});
