import { describe, expect, it } from 'vitest';
import { createEssay, createSentence } from '../essay.js';
import { sequentialIds } from '../test-utils.js';
import { ApplyOpsRequest, Essay, Note, UpsertNoteRequest } from './index.js';

const now = '2026-12-02T10:00:00.000Z';

describe('schémas', () => {
  it('valide un essai créé par la fabrique', () => {
    const essay = createEssay({ id: 'es_test0000', ownerId: 'me', now, newId: sequentialIds() });
    expect(Essay.parse(essay)).toEqual(essay);
  });

  it('refuse un essai sans section ou avec un ID mal préfixé', () => {
    const essay = createEssay({ id: 'es_test0000', ownerId: 'me', now, newId: sequentialIds() });
    expect(Essay.safeParse({ ...essay, sections: [] }).success).toBe(false);
    expect(Essay.safeParse({ ...essay, id: 'pg_test0000' }).success).toBe(false);
    expect(Essay.safeParse({ ...essay, ownerId: 'quelqu-un' }).success).toBe(false);
  });

  it('refuse un morceau de texte vide ou une marque inconnue', () => {
    const sentence = createSentence('st_test0001', [{ text: 'Ok.', marks: [] }], now);
    const bad = structuredClone(sentence);
    bad.variants[0]!.runs = [{ text: '', marks: [] }];
    const essay = createEssay({ id: 'es_test0000', ownerId: 'me', now, newId: sequentialIds() });
    essay.sections[0]!.paragraphs[0]!.sentences = [bad];
    expect(Essay.safeParse(essay).success).toBe(false);
    expect(
      ApplyOpsRequest.safeParse({
        ops: [
          {
            type: 'setParagraph',
            paragraphId: 'pg_test0001',
            sentences: [{ id: 'st_test0001', runs: [{ text: 'a', marks: ['strike'] }] }],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('valide un lot d’opérations et refuse un lot vide ou un type inconnu', () => {
    expect(
      ApplyOpsRequest.safeParse({ ops: [{ type: 'setTitle', title: 'Nouveau titre' }] }).success,
    ).toBe(true);
    expect(ApplyOpsRequest.safeParse({ ops: [] }).success).toBe(false);
    expect(ApplyOpsRequest.safeParse({ ops: [{ type: 'deleteEverything' }] }).success).toBe(false);
  });

  it('valide une note et sa requête d’upsert', () => {
    const note = {
      id: 'nt_test0001',
      ownerId: 'me',
      essayId: 'es_test0000',
      target: { kind: 'sentence', id: 'st_test0001', excerpt: 'Le chat dort.' },
      body: 'Trouver une **source**',
      origin: { type: 'manual' },
      createdAt: now,
      updatedAt: now,
    };
    expect(Note.safeParse(note).success).toBe(true);
    expect(
      UpsertNoteRequest.safeParse({
        essayId: note.essayId,
        target: note.target,
        body: note.body,
        origin: { type: 'savedForLater', fromKind: 'paragraph', fromId: 'pg_test0001' },
      }).success,
    ).toBe(true);
    expect(Note.safeParse({ ...note, target: { kind: 'page', id: 'x' } }).success).toBe(false);
  });
});
