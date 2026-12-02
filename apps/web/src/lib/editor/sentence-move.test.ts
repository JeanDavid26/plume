import { describe, expect, it } from 'vitest';
import { undo } from '@tiptap/pm/history';
import { chunksOf, paragraphsOf } from './doc-utils.js';
import { sentenceRuns } from './plugins/rewrite.js';
import { moveSentence } from './sentence-move.js';
import { content, createTestState } from './testing/editor-state.js';

const essay = () =>
  createTestState(
    content({
      id: 'sc_section0001',
      paragraphs: [
        [
          'pg_paragraph01',
          [
            ['st_aaaaaaaa0001', 'Un. '],
            ['st_bbbbbbbb0001', 'Deux. '],
            ['st_cccccccc0001', 'Trois.'],
          ],
        ],
        ['pg_paragraph02', [['st_dddddddd0001', 'Quatre.']]],
      ],
    }),
  );

/** [id court, texte] de chaque phrase de chaque paragraphe. */
const shape = (t: ReturnType<typeof essay>) =>
  paragraphsOf(t.state.doc).map((p) =>
    chunksOf(p.node).map((c) => [c.sentenceId!.slice(3, 4), c.text]),
  );

describe('moveSentence', () => {
  it('déplace une phrase dans son paragraphe et rétablit les espaces', () => {
    const t = essay();
    t.run(moveSentence('st_cccccccc0001', 'pg_paragraph01', 'st_aaaaaaaa0001'));
    expect(shape(t)[0]).toEqual([
      ['c', 'Trois. '],
      ['a', 'Un. '],
      ['b', 'Deux.'],
    ]);
    expect(paragraphsOf(t.state.doc)[0]!.node.textContent).toBe('Trois. Un. Deux.');
  });

  it('déplace une phrase à la fin de son paragraphe', () => {
    const t = essay();
    t.run(moveSentence('st_aaaaaaaa0001', 'pg_paragraph01', null));
    expect(paragraphsOf(t.state.doc)[0]!.node.textContent).toBe('Deux. Trois. Un.');
  });

  it('déplace une phrase vers un autre paragraphe', () => {
    const t = essay();
    t.run(moveSentence('st_bbbbbbbb0001', 'pg_paragraph02', null));
    expect(shape(t)).toEqual([
      [
        ['a', 'Un. '],
        ['c', 'Trois.'],
      ],
      [
        ['d', 'Quatre. '],
        ['b', 'Deux.'],
      ],
    ]);
  });

  it('vide un paragraphe sans le supprimer', () => {
    const t = essay();
    t.run(moveSentence('st_dddddddd0001', 'pg_paragraph01', 'st_aaaaaaaa0001'));
    expect(paragraphsOf(t.state.doc)[1]!.node.content.size).toBe(0);
    expect(paragraphsOf(t.state.doc)[0]!.node.textContent).toBe('Quatre. Un. Deux. Trois.');
    t.state.doc.check();
  });

  it('garde la mise en forme de la phrase déplacée', () => {
    const t = createTestState({
      sections: [
        {
          id: 'sc_section0001',
          title: '',
          paragraphs: [
            {
              id: 'pg_paragraph01',
              sentences: [
                {
                  id: 'st_aaaaaaaa0001',
                  runs: [
                    { text: 'Très ', marks: [] },
                    { text: 'important', marks: ['bold'] },
                  ],
                },
                { id: 'st_bbbbbbbb0001', runs: [{ text: 'Suite. ', marks: [] }] },
              ],
            },
          ],
        },
      ],
    });
    t.run(moveSentence('st_aaaaaaaa0001', 'pg_paragraph01', null));
    expect(paragraphsOf(t.state.doc)[0]!.node.textContent).toBe('Suite. Très important');
    expect(sentenceRuns(t.state, 'st_aaaaaaaa0001')).toEqual([
      { text: 'Très ', marks: [] },
      { text: 'important', marks: ['bold'] },
    ]);
  });

  it('ne fait rien si la phrase est déjà à cette place ou si la cible est inconnue', () => {
    const t = essay();
    expect(t.run(moveSentence('st_bbbbbbbb0001', 'pg_paragraph01', 'st_bbbbbbbb0001'))).toBe(false);
    expect(t.run(moveSentence('st_aaaaaaaa0001', 'pg_paragraph01', 'st_aaaaaaaa0001'))).toBe(false);
    expect(t.run(moveSentence('st_inconnue01', 'pg_paragraph01', null))).toBe(false);
    expect(t.run(moveSentence('st_aaaaaaaa0001', 'pg_inconnu001', null))).toBe(false);
  });

  it('les IDs sont conservés après re-segmentation, et undo remet tout en place', () => {
    const t = essay();
    t.run(moveSentence('st_cccccccc0001', 'pg_paragraph02', null));
    t.segment();
    expect(shape(t)[1]).toEqual([
      ['d', 'Quatre. '],
      ['c', 'Trois.'],
    ]);
    t.run(undo);
    expect(paragraphsOf(t.state.doc).map((p) => p.node.textContent)).toEqual([
      'Un. Deux. Trois.',
      'Quatre.',
    ]);
  });
});
