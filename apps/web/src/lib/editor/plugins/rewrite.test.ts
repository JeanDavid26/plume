import { describe, expect, it } from 'vitest';
import type { EditorState } from '@tiptap/pm/state';
import type { DecorationSet } from '@tiptap/pm/view';
import { undo } from '@tiptap/pm/history';
import { chunksOf, paragraphsOf } from '../doc-utils.js';
import { content, createTestState } from '../testing/editor-state.js';
import {
  replaceSentence,
  rewriteKey,
  rewritePlugin,
  sentenceRange,
  sentenceRuns,
} from './rewrite.js';

const setup = () => {
  const plugin = rewritePlugin();
  const t = createTestState(
    content({
      id: 'sc_section0001',
      paragraphs: [
        [
          'pg_paragraph01',
          [
            ['st_aaaaaaaa0001', 'Le chat dort. '],
            ['st_bbbbbbbb0001', 'Le chien court.'],
          ],
        ],
      ],
    }),
    [plugin],
  );
  const decorations = () =>
    (plugin.props.decorations!.call(plugin, t.state) as DecorationSet).find();
  const attributesOf = (state: EditorState) =>
    (plugin.props.attributes as (s: EditorState) => Record<string, string>).call(plugin, state);
  return { t, plugin, decorations, attributesOf };
};

describe('phrases dans l’éditeur', () => {
  it('donne l’intervalle et le texte formaté d’une phrase', () => {
    const { t } = setup();
    const range = sentenceRange(t.state, 'st_bbbbbbbb0001')!;
    expect(t.state.doc.textBetween(range.from, range.to)).toBe('Le chien court.');
    expect(sentenceRuns(t.state, 'st_aaaaaaaa0001')).toEqual([
      { text: 'Le chat dort. ', marks: [] },
    ]);
    expect(sentenceRange(t.state, 'st_inconnue01')).toBeNull();
  });

  it('remplace le texte d’une phrase en gardant son ID, hors historique', () => {
    const { t } = setup();
    t.cursorAt('court').type(' vite'); // une frappe, dans l'historique
    t.apply(
      replaceSentence(t.state, 'st_aaaaaaaa0001', [
        { text: 'Le chat ', marks: [] },
        { text: 'somnole', marks: ['italic'] },
        { text: '. ', marks: [] },
      ])!,
    );
    const chunks = chunksOf(paragraphsOf(t.state.doc)[0]!.node);
    expect(chunks).toEqual([
      { sentenceId: 'st_aaaaaaaa0001', text: 'Le chat somnole. ' },
      { sentenceId: 'st_bbbbbbbb0001', text: 'Le chien court vite.' },
    ]);
    expect(sentenceRuns(t.state, 'st_aaaaaaaa0001')[1]).toEqual({
      text: 'somnole',
      marks: ['italic'],
    });
    // Ctrl+Z annule la frappe, pas le choix de variante
    t.run(undo);
    expect(paragraphsOf(t.state.doc)[0]!.node.textContent).toBe('Le chat somnole. Le chien court.');
  });

  it('refuse de remplacer par un texte vide', () => {
    const { t } = setup();
    expect(replaceSentence(t.state, 'st_aaaaaaaa0001', [])).toBeNull();
  });
});

describe('plugin de réécriture', () => {
  it('inactif : aucune décoration ni classe', () => {
    const { t, decorations, attributesOf } = setup();
    expect(decorations()).toHaveLength(0);
    expect(attributesOf(t.state)).toEqual({});
  });

  it('actif : met la phrase courante en avant et marque l’éditeur', () => {
    const { t, decorations, attributesOf } = setup();
    t.apply(t.state.tr.setMeta(rewriteKey, { active: true, sentenceId: 'st_bbbbbbbb0001' }));
    expect(attributesOf(t.state)).toEqual({ class: 'rewrite-focus' });
    const [deco] = decorations();
    expect(t.state.doc.textBetween(deco!.from, deco!.to)).toBe('Le chien court.');
  });

  it('aperçu : masque la phrase et affiche la variante à sa place', () => {
    const { t, decorations } = setup();
    t.apply(
      t.state.tr.setMeta(rewriteKey, {
        active: true,
        sentenceId: 'st_aaaaaaaa0001',
        preview: [{ text: 'Le chat somnole. ', marks: [] }],
      }),
    );
    const found = decorations();
    expect(found).toHaveLength(2);
    // Le document n'est pas modifié par l'aperçu
    expect(paragraphsOf(t.state.doc)[0]!.node.textContent).toBe('Le chat dort. Le chien court.');
  });
});

describe('variante choisie qui commence par une minuscule', () => {
  it('reste une phrase à part, même après une frappe dans le paragraphe', () => {
    const { t } = setup();
    t.apply(replaceSentence(t.state, 'st_bbbbbbbb0001', [{ text: 'il court vite.', marks: [] }])!);
    t.segment();
    t.cursorAt('dort').type(' bien').segment();
    expect(chunksOf(paragraphsOf(t.state.doc)[0]!.node)).toEqual([
      { sentenceId: 'st_aaaaaaaa0001', text: 'Le chat dort bien. ' },
      { sentenceId: 'st_bbbbbbbb0001', text: 'il court vite.' },
    ]);
  });
});
