import { getSchema, Mark, mergeAttributes, Node, type AnyExtension } from '@tiptap/core';
import Bold from '@tiptap/extension-bold';
import Italic from '@tiptap/extension-italic';
import Text from '@tiptap/extension-text';
import Underline from '@tiptap/extension-underline';

/**
 * Schéma de l'éditeur : doc > section+ > (sectionTitle, paragraph+) > text.
 * Les sections et paragraphes portent un attribut `id` ; chaque phrase est un mark
 * `sentence{id}` posé sur son texte (voir DECISIONS.md).
 */

const idAttribute = {
  id: {
    default: null as string | null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-id'),
    renderHTML: (attrs: Record<string, unknown>) =>
      attrs.id ? { 'data-id': String(attrs.id) } : {},
  },
};

export const EssayDocument = Node.create({
  name: 'doc',
  topNode: true,
  content: 'section+',
});

export const Section = Node.create({
  name: 'section',
  content: 'sectionTitle paragraph+',
  defining: true,
  // Les suppressions et jointures natives ne traversent pas une section
  isolating: true,
  addAttributes: () => idAttribute,
  parseHTML: () => [{ tag: 'section' }],
  renderHTML: ({ HTMLAttributes }) => [
    'section',
    mergeAttributes(HTMLAttributes, { class: 'essay-section' }),
    0,
  ],
});

export const SectionTitle = Node.create({
  name: 'sectionTitle',
  content: 'text*',
  marks: '',
  defining: true,
  parseHTML: () => [{ tag: 'h2' }],
  renderHTML: () => ['h2', { class: 'section-title' }, 0],
});

export const Paragraph = Node.create({
  name: 'paragraph',
  content: 'text*',
  marks: '_',
  addAttributes: () => idAttribute,
  parseHTML: () => [{ tag: 'p' }],
  renderHTML: ({ HTMLAttributes }) => ['p', HTMLAttributes, 0],
});

export const SentenceMark = Mark.create({
  name: 'sentence',
  // Priorité haute : le mark est placé avant les autres dans le schéma, donc à l'extérieur
  priority: 2000,
  // La frappe en fin de phrase reste dans la phrase ; la segmentation corrige ensuite
  inclusive: true,
  addAttributes: () => ({
    id: {
      default: null as string | null,
      parseHTML: (el: HTMLElement) => el.getAttribute('data-sid'),
      renderHTML: (attrs: Record<string, unknown>) =>
        attrs.id ? { 'data-sid': String(attrs.id) } : {},
    },
  }),
  parseHTML: () => [{ tag: 'span[data-sid]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});

/** Extensions qui définissent le schéma (sans comportement d'interface). */
export const schemaExtensions: AnyExtension[] = [
  EssayDocument,
  Section,
  SectionTitle,
  Paragraph,
  Text,
  SentenceMark,
  Bold,
  Italic,
  Underline,
];

export const essaySchema = getSchema(schemaExtensions);

export const NODE = {
  section: 'section',
  sectionTitle: 'sectionTitle',
  paragraph: 'paragraph',
} as const;
