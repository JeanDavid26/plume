import { Extension, type AnyExtension } from '@tiptap/core';
import { Placeholder, UndoRedo } from '@tiptap/extensions';
import type { IdGenerator } from '@plume/shared';
import { backspaceAtBlockStart, enterInTitle, splitSectionAfterParagraph } from './commands.js';
import { blockHandlesPlugin } from './plugins/block-handles.js';
import { blockIdsPlugin } from './plugins/block-ids.js';
import { highlightPlugin } from './plugins/highlight.js';
import { openSectionsPlugin } from './plugins/open-sections.js';
import { hintsPlugin } from './plugins/hints.js';
import { sentenceOutlinePlugin } from './plugins/outline.js';
import { pasteIdsPlugin } from './plugins/paste.js';
import { rewritePlugin } from './plugins/rewrite.js';
import { sentencesPlugin } from './plugins/sentences.js';
import { NODE, schemaExtensions } from './schema.js';

/** Comportements propres à Plume : raccourcis de structure et plugins d'IDs. */
function plumeBehaviour(newId: IdGenerator, locale: string) {
  return Extension.create({
    name: 'plumeBehaviour',
    // Avant le keymap de base de TipTap (priorité 100)
    priority: 1000,
    addKeyboardShortcuts() {
      return {
        Enter: ({ editor }) => enterInTitle(newId)(editor.state, editor.view.dispatch),
        Backspace: ({ editor }) => backspaceAtBlockStart()(editor.state, editor.view.dispatch),
        'Mod-Enter': ({ editor }) =>
          splitSectionAfterParagraph(newId)(editor.state, editor.view.dispatch),
      };
    },
    addProseMirrorPlugins() {
      return [
        blockIdsPlugin(newId),
        pasteIdsPlugin(newId),
        sentencesPlugin({ newId, locale }),
        sentenceOutlinePlugin(),
        highlightPlugin(),
        openSectionsPlugin(),
        hintsPlugin(),
        rewritePlugin(),
        blockHandlesPlugin(newId),
      ];
    },
  });
}

export function createEditorExtensions(newId: IdGenerator, locale = 'fr'): AnyExtension[] {
  return [
    ...schemaExtensions,
    UndoRedo,
    Placeholder.configure({
      includeChildren: true,
      placeholder: ({ node }) =>
        node.type.name === NODE.sectionTitle ? 'Titre de section' : 'Écrivez ici…',
    }),
    plumeBehaviour(newId, locale),
  ];
}
