import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import { TextSelection, type Command } from '@tiptap/pm/state';
import type { IdGenerator } from '@plume/shared';
import { NODE } from './schema.js';

/**
 * Entrée dans un titre de section : le texte après le curseur part dans un nouveau
 * paragraphe placé juste sous le titre, et le curseur s'y place.
 */
export function enterInTitle(newId: IdGenerator): Command {
  return (state, dispatch) => {
    const { $from, empty } = state.selection;
    if (!empty || $from.parent.type.name !== NODE.sectionTitle) return false;
    const firstParagraph = $from.node(1).child(1);
    if ($from.parentOffset === $from.parent.content.size && firstParagraph.content.size === 0) {
      // Fin du titre et premier paragraphe vide : on y va, sans en créer un autre
      if (dispatch) {
        const inside = $from.after() + 1;
        dispatch(state.tr.setSelection(TextSelection.create(state.doc, inside)).scrollIntoView());
      }
      return true;
    }
    if (dispatch) {
      const titleEnd = $from.end();
      const rest = $from.parent.content.cut($from.parentOffset);
      const paragraph = state.schema.nodes.paragraph!.create({ id: newId('paragraph') }, rest);
      const tr = state.tr.delete($from.pos, titleEnd);
      // Après la suppression, la fin du titre est au curseur ; le paragraphe va juste après
      const insertAt = $from.pos + 1;
      tr.insert(insertAt, paragraph);
      tr.setSelection(TextSelection.create(tr.doc, insertAt + 1));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/**
 * Retour arrière au tout début d'un bloc, là où la jointure native casserait la structure :
 * - premier paragraphe d'une section, vide (et pas le seul) : il est supprimé, le curseur
 *   remonte en fin de titre ;
 * - début du premier paragraphe d'une section : le curseur remonte en fin de titre ;
 * - début d'un titre vide (hors première section) : la section fusionne avec la précédente ;
 * - début d'un titre non vide : le curseur va en fin du dernier paragraphe précédent.
 */
export function backspaceAtBlockStart(): Command {
  return (state, dispatch) => {
    const { $from, empty } = state.selection;
    if (!empty || $from.parentOffset !== 0) return false;
    const section = $from.node(-1);
    const sectionIndex = $from.index(0);
    const indexInSection = $from.index(1);

    if ($from.parent.type.name === NODE.paragraph) {
      if (indexInSection !== 1) return false; // jointure normale entre paragraphes
      if (dispatch) {
        const titleEnd = $from.before() - 1;
        const tr = state.tr;
        // Paragraphe vide en tête de section : on le retire (il en reste au moins un)
        if ($from.parent.content.size === 0 && section.childCount > 2) {
          tr.delete($from.before(), $from.after());
        }
        dispatch(tr.setSelection(TextSelection.create(tr.doc, titleEnd)).scrollIntoView());
      }
      return true;
    }

    if ($from.parent.type.name !== NODE.sectionTitle) return false;
    if (sectionIndex === 0) return true; // rien avant : on ne fait rien
    const sectionStart = $from.before(1);
    // Fin du contenu de la section précédente = juste avant sa balise fermante
    const previousContentEnd = sectionStart - 1;

    if (dispatch) {
      if ($from.parent.content.size > 0) {
        // Fin du texte du dernier paragraphe de la section précédente
        dispatch(state.tr.setSelection(TextSelection.create(state.doc, previousContentEnd - 1)));
        return true;
      }
      const paragraphs: PMNode[] = [];
      section.forEach((child, _offset, index) => {
        if (index > 0) paragraphs.push(child);
      });
      const tr = state.tr.delete(sectionStart, sectionStart + section.nodeSize);
      tr.insert(previousContentEnd, Fragment.from(paragraphs));
      // Curseur au début du premier paragraphe déplacé
      tr.setSelection(TextSelection.create(tr.doc, previousContentEnd + 1));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/**
 * Nouvelle section après le paragraphe courant : les paragraphes suivants de la section
 * y passent (ou un paragraphe vide s'il n'y en a pas) ; le curseur va dans le nouveau titre.
 */
export function splitSectionAfterParagraph(newId: IdGenerator): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    if ($from.parent.type.name !== NODE.paragraph) return false;
    if (dispatch) {
      const section = $from.node(1);
      const sectionEnd = $from.after(1);
      const indexInSection = $from.index(1);
      const following: PMNode[] = [];
      section.forEach((child, _offset, index) => {
        if (index > indexInSection) following.push(child);
      });
      const { nodes } = state.schema;
      const newSection = nodes.section!.create({ id: newId('section') }, [
        nodes.sectionTitle!.create(),
        ...(following.length ? following : [nodes.paragraph!.create({ id: newId('paragraph') })]),
      ]);
      const paragraphEnd = $from.after(2);
      const tr = state.tr.delete(paragraphEnd, sectionEnd - 1);
      const insertAt = tr.mapping.map(sectionEnd);
      tr.insert(insertAt, newSection);
      // Dans le titre vide : section (+1), titre (+1)
      tr.setSelection(TextSelection.create(tr.doc, insertAt + 2));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}
