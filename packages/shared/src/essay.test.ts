import { describe, expect, it } from 'vitest';
import { applyOps } from './apply-ops.js';
import { checkEssayInvariants, collectIds, createEssay, toEssaySummary } from './essay.js';
import { textToRuns } from './runs.js';
import { sequentialIds } from './test-utils.js';

const now = '2026-12-02T10:00:00.000Z';

describe('essay', () => {
  const essay = applyOps(
    createEssay({ id: 'es_test0000', title: 'Essai', now, newId: sequentialIds() }),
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
    const fresh = createEssay({ id: 'es_test0000', now, newId: sequentialIds() });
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
      createdAt: now,
      updatedAt: now,
      wordCount: 4,
    });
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
