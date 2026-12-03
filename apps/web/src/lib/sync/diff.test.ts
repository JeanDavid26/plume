import { describe, expect, it } from 'vitest';
import { applyOps, createEssay, type Essay } from '@plume/shared';
import { contentFromEssay, type EssayContent } from '../editor/convert.js';
import { chunkOps, diffContent } from './diff.js';

const text = (t: string) => [{ text: t, marks: [] as never[] }];

const base: EssayContent = {
  sections: [
    {
      id: 'sc_section0001',
      title: 'Intro',
      paragraphs: [
        { id: 'pg_paragraph01', sentences: [{ id: 'st_aaaaaaaa0001', runs: text('Un. ') }] },
        { id: 'pg_paragraph02', sentences: [{ id: 'st_bbbbbbbb0001', runs: text('Deux.') }] },
      ],
    },
  ],
};

const clone = (c: EssayContent) => structuredClone(c);

describe('diffContent', () => {
  it('ne produit rien quand rien ne change', () => {
    expect(diffContent(base, clone(base))).toEqual([]);
  });

  it('ne renvoie que le paragraphe modifié', () => {
    const next = clone(base);
    next.sections[0]!.paragraphs[1]!.sentences[0]!.runs = text('Deux bis.');
    expect(diffContent(base, next)).toEqual([
      {
        type: 'setParagraph',
        paragraphId: 'pg_paragraph02',
        sentences: [{ id: 'st_bbbbbbbb0001', runs: text('Deux bis.') }],
      },
    ]);
  });

  it('détecte un changement de mise en forme', () => {
    const next = clone(base);
    next.sections[0]!.paragraphs[0]!.sentences[0]!.runs = [{ text: 'Un. ', marks: ['bold'] }];
    expect(diffContent(base, next).map((o) => o.type)).toEqual(['setParagraph']);
  });

  it('envoie le squelette puis le nouveau paragraphe', () => {
    const next = clone(base);
    next.sections[0]!.paragraphs.push({
      id: 'pg_paragraph03',
      sentences: [{ id: 'st_cccccccc0001', runs: text('Trois.') }],
    });
    const ops = diffContent(base, next);
    expect(ops.map((o) => o.type)).toEqual(['setStructure', 'setParagraph']);
    expect(ops[0]).toMatchObject({
      sections: [{ paragraphIds: ['pg_paragraph01', 'pg_paragraph02', 'pg_paragraph03'] }],
    });
  });

  it('un nouveau paragraphe vide ne demande que le squelette', () => {
    const next = clone(base);
    next.sections[0]!.paragraphs.push({ id: 'pg_paragraph03', sentences: [] });
    expect(diffContent(base, next).map((o) => o.type)).toEqual(['setStructure']);
  });

  it('un réordonnancement ou un titre modifié ne demande que le squelette', () => {
    const next = clone(base);
    next.sections[0]!.paragraphs.reverse();
    next.sections[0]!.title = 'Introduction';
    expect(diffContent(base, next).map((o) => o.type)).toEqual(['setStructure']);
  });

  it('appliquer le diff au serveur redonne le contenu local', () => {
    const now = '2026-12-02T10:00:00.000Z';
    let n = 0;
    const essay: Essay = createEssay({
      id: 'es_abcdefgh0001',
      ownerId: 'me',
      now,
      newId: (k) => `${k === 'section' ? 'sc' : 'pg'}_seed${String(++n).padStart(6, '0')}`,
    });
    const local = contentFromEssay(essay);
    local.sections[0]!.title = 'Titre';
    local.sections[0]!.paragraphs[0]!.sentences = [{ id: 'st_aaaaaaaa0001', runs: text('A. ') }];
    local.sections.push({
      id: 'sc_section0002',
      title: 'Suite',
      paragraphs: [
        { id: 'pg_paragraph09', sentences: [{ id: 'st_zzzzzzzz0001', runs: text('Z.') }] },
      ],
    });
    const server = applyOps(essay, diffContent(contentFromEssay(essay), local), now);
    expect(contentFromEssay(server)).toEqual(local);
  });
});

describe('chunkOps', () => {
  it('découpe en lots de taille maximale', () => {
    const ops = Array.from({ length: 5 }, (_, i) => ({ type: 'setTitle' as const, title: `${i}` }));
    expect(chunkOps(ops, 2).map((c) => c.length)).toEqual([2, 2, 1]);
  });
});
