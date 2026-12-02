import { describe, expect, it } from 'vitest';
import type { DecorationSet } from '@tiptap/pm/view';
import { content, createTestState } from '../testing/editor-state.js';
import { highlightKey, highlightPlugin } from './highlight.js';

describe('surlignage', () => {
  it('met en évidence le paragraphe ciblé, puis plus rien', () => {
    const plugin = highlightPlugin();
    const t = createTestState(
      content({
        id: 'sc_section0001',
        paragraphs: [
          ['pg_paragraph01', [['st_aaaaaaaa0001', 'Un.']]],
          ['pg_paragraph02', [['st_bbbbbbbb0001', 'Deux.']]],
        ],
      }),
      [plugin],
    );
    const decorations = () =>
      (plugin.props.decorations!.call(plugin, t.state) as DecorationSet).find();

    t.apply(t.state.tr.setMeta(highlightKey, { kind: 'paragraph', id: 'pg_paragraph02' }));
    const found = decorations();
    expect(found).toHaveLength(1);
    expect(t.state.doc.nodeAt(found[0]!.from)!.attrs.id).toBe('pg_paragraph02');

    t.apply(t.state.tr.setMeta(highlightKey, null));
    expect(decorations()).toHaveLength(0);
  });

  it('met en évidence une phrase (décoration en ligne)', () => {
    const plugin = highlightPlugin();
    const t = createTestState(
      content({
        id: 'sc_section0001',
        paragraphs: [
          [
            'pg_paragraph01',
            [
              ['st_aaaaaaaa0001', 'Un. '],
              ['st_bbbbbbbb0001', 'Deux.'],
            ],
          ],
        ],
      }),
      [plugin],
    );
    t.apply(t.state.tr.setMeta(highlightKey, { kind: 'sentence', id: 'st_bbbbbbbb0001' }));
    const found = (plugin.props.decorations!.call(plugin, t.state) as DecorationSet).find();
    expect(found).toHaveLength(1);
    expect(t.state.doc.textBetween(found[0]!.from, found[0]!.to)).toBe('Deux.');
  });
});
