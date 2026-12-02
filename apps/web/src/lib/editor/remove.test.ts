import { describe, expect, it } from 'vitest';
import { undo } from '@tiptap/pm/history';
import { paragraphsOf } from './doc-utils.js';
import { runsToMarkdown } from './markdown-export.js';
import { removeSentence } from './sentence-move.js';
import { removeParagraph } from './structure.js';
import { content, createTestState } from './testing/editor-state.js';

const essay = () =>
  createTestState(
    content(
      {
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
      },
      { id: 'sc_section0002', paragraphs: [['pg_paragraph03', [['st_eeeeeeee0001', 'Cinq.']]]] },
    ),
  );

const texts = (t: ReturnType<typeof essay>) =>
  paragraphsOf(t.state.doc).map((p) => p.node.textContent);

describe('removeSentence', () => {
  it('retire une phrase du milieu, de la fin ou du début, espaces compris', () => {
    const t = essay();
    t.run(removeSentence('st_bbbbbbbb0001'));
    expect(texts(t)[0]).toBe('Un. Trois.');
    t.run(removeSentence('st_cccccccc0001'));
    expect(texts(t)[0]).toBe('Un.');
    t.run(removeSentence('st_aaaaaaaa0001'));
    expect(texts(t)[0]).toBe('');
    expect(paragraphsOf(t.state.doc)).toHaveLength(3); // le paragraphe vide reste
    t.state.doc.check();
  });

  it('s’annule avec undo et refuse une phrase inconnue', () => {
    const t = essay();
    t.run(removeSentence('st_bbbbbbbb0001'));
    t.run(undo);
    expect(texts(t)[0]).toBe('Un. Deux. Trois.');
    expect(t.run(removeSentence('st_inconnue01'))).toBe(false);
  });
});

describe('removeParagraph', () => {
  it('retire un paragraphe, ou le remplace par un vide s’il était seul dans sa section', () => {
    const t = essay();
    t.run(removeParagraph('pg_paragraph02', t.newId));
    expect(texts(t)).toEqual(['Un. Deux. Trois.', 'Cinq.']);
    t.run(removeParagraph('pg_paragraph03', t.newId));
    expect(texts(t)).toEqual(['Un. Deux. Trois.', '']);
    expect(paragraphsOf(t.state.doc)[1]!.id).toMatch(/^pg_gen/);
    t.state.doc.check();
    expect(t.run(removeParagraph('pg_inconnu001', t.newId))).toBe(false);
  });
});

describe('runsToMarkdown', () => {
  it('convertit gras et italique, garde le souligné en texte simple', () => {
    expect(
      runsToMarkdown([
        { text: 'Un ', marks: [] },
        { text: 'mot fort ', marks: ['bold'] },
        { text: 'et', marks: ['italic'] },
        { text: ' souligné', marks: ['underline'] },
        { text: ' tout', marks: ['bold', 'italic'] },
      ]),
    ).toBe('Un **mot fort** *et* souligné ***tout***');
  });
});
