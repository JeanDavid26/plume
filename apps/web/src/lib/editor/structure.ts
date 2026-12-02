import type { Node as PMNode } from '@tiptap/pm/model';
import { TextSelection, type Command, type EditorState } from '@tiptap/pm/state';
import type { IdGenerator } from '@plume/shared';
import { chunksOf, paragraphsOf } from './doc-utils.js';
import type { MoveTarget } from './outline.js';
import { NODE } from './schema.js';

interface Located {
  node: PMNode;
  pos: number;
}

function findSection(doc: PMNode, id: string): Located | null {
  let found: Located | null = null;
  doc.forEach((node, offset) => {
    if (!found && node.attrs.id === id) found = { node, pos: offset };
  });
  return found;
}

function findParagraph(doc: PMNode, id: string): (Located & { section: Located }) | null {
  let found: (Located & { section: Located }) | null = null;
  doc.forEach((section, sectionPos) => {
    if (found) return;
    section.forEach((child, offset) => {
      if (!found && child.type.name === NODE.paragraph && child.attrs.id === id) {
        found = {
          node: child,
          pos: sectionPos + 1 + offset,
          section: { node: section, pos: sectionPos },
        };
      }
    });
  });
  return found;
}

/** Déplace une section avant `beforeId` (ou en dernière position si null). */
export function moveSection(id: string, beforeId: string | null): Command {
  return (state, dispatch) => {
    if (id === beforeId) return false;
    const source = findSection(state.doc, id);
    if (!source) return false;
    if (dispatch) {
      const tr = state.tr.delete(source.pos, source.pos + source.node.nodeSize);
      const target = beforeId ? findSection(tr.doc, beforeId) : null;
      if (beforeId && !target) return false;
      tr.insert(target ? target.pos : tr.doc.content.size, source.node);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/**
 * Déplace un paragraphe dans une section, avant `beforeId` (ou à la fin si null). Si la
 * section d'origine se retrouve sans paragraphe, elle reçoit un paragraphe vide.
 */
export function moveParagraph(
  id: string,
  sectionId: string,
  beforeId: string | null,
  newId: IdGenerator,
): Command {
  return (state, dispatch) => {
    if (id === beforeId) return false;
    const source = findParagraph(state.doc, id);
    if (!source || !findSection(state.doc, sectionId)) return false;
    if (dispatch) {
      const end = source.pos + source.node.nodeSize;
      // S'il ne restait que ce paragraphe (plus le titre), la section en garde un vide.
      // Un remplacement direct, car une simple suppression ferait créer par ProseMirror un
      // paragraphe de remplissage sans ID pour respecter le schéma.
      const tr =
        source.section.node.childCount === 2
          ? state.tr.replaceWith(
              source.pos,
              end,
              state.schema.nodes.paragraph!.create({ id: newId('paragraph') }),
            )
          : state.tr.delete(source.pos, end);
      const section = findSection(tr.doc, sectionId)!;
      let insertAt = section.pos + section.node.nodeSize - 1; // fin du contenu de la section
      if (beforeId) {
        const before = findParagraph(tr.doc, beforeId);
        if (!before || before.section.pos !== section.pos) return false;
        insertAt = before.pos;
      }
      tr.insert(insertAt, source.node);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

export function applyMove(target: MoveTarget, newId: IdGenerator): Command {
  return target.kind === 'section'
    ? moveSection(target.id, target.beforeId)
    : moveParagraph(target.id, target.sectionId, target.beforeId, newId);
}

/** Ajoute une section à la fin de l'essai et place le curseur dans son titre. */
export function addSection(newId: IdGenerator): Command {
  return (state, dispatch) => {
    if (dispatch) {
      const { nodes } = state.schema;
      const section = nodes.section!.create({ id: newId('section') }, [
        nodes.sectionTitle!.create(),
        nodes.paragraph!.create({ id: newId('paragraph') }),
      ]);
      const at = state.doc.content.size;
      const tr = state.tr.insert(at, section);
      tr.setSelection(TextSelection.create(tr.doc, at + 2));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/** Position du début du texte d'une cible (titre de section, paragraphe ou phrase), ou null. */
export function blockTextStart(
  state: EditorState,
  target: { kind: 'section' | 'paragraph' | 'sentence'; id: string },
): number | null {
  if (target.kind === 'sentence') {
    for (const p of paragraphsOf(state.doc)) {
      let pos = p.pos + 1;
      for (const chunk of chunksOf(p.node)) {
        if (chunk.sentenceId === target.id) return pos;
        pos += chunk.text.length;
      }
    }
    return null;
  }
  if (target.kind === 'section') {
    const section = findSection(state.doc, target.id);
    return section ? section.pos + 2 : null;
  }
  const paragraph = findParagraph(state.doc, target.id);
  return paragraph ? paragraph.pos + 1 : null;
}

/**
 * Retire un paragraphe. S'il était le seul de sa section, il est remplacé par un paragraphe
 * vide (le schéma en exige un). Annulable.
 */
export function removeParagraph(id: string, newId: IdGenerator): Command {
  return (state, dispatch) => {
    const source = findParagraph(state.doc, id);
    if (!source) return false;
    if (dispatch) {
      const end = source.pos + source.node.nodeSize;
      const tr =
        source.section.node.childCount === 2
          ? state.tr.replaceWith(
              source.pos,
              end,
              state.schema.nodes.paragraph!.create({ id: newId('paragraph') }),
            )
          : state.tr.delete(source.pos, end);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}
