import { describe, expect, it } from 'vitest';
import type { DecorationSet } from '@tiptap/pm/view';
import { content, createTestState } from '../testing/editor-state.js';
import { openSectionsKey, openSectionsPlugin } from './open-sections.js';

describe('sections dépliées dans le plan', () => {
  it('marque seulement les sections dépliées', () => {
    const plugin = openSectionsPlugin();
    const t = createTestState(
      content(
        { id: 'sc_section0001', paragraphs: [['pg_paragraph01', [['st_aaaaaaaa0001', 'A.']]]] },
        { id: 'sc_section0002', paragraphs: [['pg_paragraph02', [['st_bbbbbbbb0001', 'B.']]]] },
      ),
      [plugin],
    );
    const marked = () =>
      (plugin.props.decorations!.call(plugin, t.state) as DecorationSet)
        .find()
        .map((d) => t.state.doc.nodeAt(d.from)!.attrs.id as string);
    expect(marked()).toEqual([]);
    t.apply(t.state.tr.setMeta(openSectionsKey, new Set(['sc_section0002'])));
    expect(marked()).toEqual(['sc_section0002']);
  });
});
