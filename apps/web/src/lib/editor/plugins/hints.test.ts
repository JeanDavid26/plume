import { describe, expect, it } from 'vitest';
import type { DecorationSet } from '@tiptap/pm/view';
import { content, createTestState } from '../testing/editor-state.js';
import { hintsKey, hintsPlugin, type HintMark } from './hints.js';

function setup() {
  const plugin = hintsPlugin();
  const t = createTestState(
    content({
      id: 'sc_section0001',
      paragraphs: [
        [
          'pg_paragraph01',
          [
            ['st_aaaaaaaa0001', 'Bon, je sais pas. '],
            ['st_bbbbbbbb0001', 'J’ai cloner le dépôt.'],
          ],
        ],
      ],
    }),
    [plugin],
  );
  const found = () =>
    (plugin.props.decorations!.call(plugin, t.state) as DecorationSet).find().map((d) => ({
      text: t.state.doc.textBetween(d.from, d.to),
      class: (d as unknown as { type: { attrs: { class: string } } }).type.attrs.class,
    }));
  const show = (hints: HintMark[], activeId: string | null = null) =>
    t.apply(t.state.tr.setMeta(hintsKey, { hints, activeId }));
  return { found, show };
}

const hint = (over: Partial<HintMark> = {}): HintMark => ({
  id: 'hn_aaaaaaaa0001',
  sentenceId: 'st_bbbbbbbb0001',
  quote: 'J’ai cloner',
  level: 1,
  ...over,
});

describe('soulignement des indices', () => {
  it('niveau 1 : toute la phrase, sans l’espace final', () => {
    const { found, show } = setup();
    show([hint({ sentenceId: 'st_aaaaaaaa0001', quote: 'je sais pas' })]);
    expect(found()).toEqual([{ text: 'Bon, je sais pas.', class: 'hint-sentence' }]);
  });

  it('niveau 2 : le passage exact, mis en avant au survol', () => {
    const { found, show } = setup();
    show([hint({ level: 2 })], 'hn_aaaaaaaa0001');
    expect(found()).toEqual([{ text: 'J’ai cloner', class: 'hint-quote is-active' }]);
  });

  it('passage modifié depuis : retour à la phrase entière ; phrase disparue : rien', () => {
    const { found, show } = setup();
    show([
      hint({ level: 3, quote: 'introuvable' }),
      hint({ id: 'hn_x', sentenceId: 'st_absente0001' }),
    ]);
    expect(found()).toEqual([{ text: 'J’ai cloner le dépôt.', class: 'hint-sentence' }]);
  });
});
