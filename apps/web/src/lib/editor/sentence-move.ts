import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import type { Command } from '@tiptap/pm/state';
import { paragraphsOf, sentenceIdOf, type PositionedNode } from './doc-utils.js';

/** Une phrase d'un paragraphe : ses nœuds de texte (mises en forme comprises). */
interface SentenceGroup {
  id: string | null;
  nodes: PMNode[];
}

function groupsOf(paragraph: PMNode): SentenceGroup[] {
  const groups: SentenceGroup[] = [];
  paragraph.forEach((child) => {
    const id = sentenceIdOf(child);
    const last = groups.at(-1);
    if (last && last.id === id) last.nodes.push(child);
    else groups.push({ id, nodes: [child] });
  });
  return groups;
}

const groupText = (g: SentenceGroup) => g.nodes.map((n) => n.text ?? '').join('');

/** Ajoute une espace en fin de phrase (avec la mise en forme de son dernier morceau). */
function withTrailingSpace(group: SentenceGroup): SentenceGroup {
  if (/\s$/.test(groupText(group))) return group;
  const last = group.nodes.at(-1)!;
  return {
    ...group,
    nodes: [...group.nodes.slice(0, -1), last.type.schema.text(`${last.text} `, last.marks)],
  };
}

/** Retire les espaces de fin d'une phrase. */
function withoutTrailingSpace(group: SentenceGroup): SentenceGroup {
  const nodes = [...group.nodes];
  while (nodes.length) {
    const last = nodes.at(-1)!;
    const trimmed = (last.text ?? '').replace(/\s+$/, '');
    if (trimmed) {
      nodes[nodes.length - 1] = last.type.schema.text(trimmed, last.marks);
      break;
    }
    nodes.pop();
  }
  return { ...group, nodes };
}

/**
 * Espaces entre phrases après un déplacement : chaque phrase sauf la dernière se termine par
 * une espace (sinon elle se collerait à la suivante), la dernière n'en garde pas.
 */
function normalizeSpacing(groups: SentenceGroup[]): SentenceGroup[] {
  return groups
    .map((g, i) => (i < groups.length - 1 ? withTrailingSpace(g) : withoutTrailingSpace(g)))
    .filter((g) => g.nodes.length > 0);
}

const fragmentOf = (groups: SentenceGroup[]) => Fragment.from(groups.flatMap((g) => g.nodes));

function findSentence(paragraphs: PositionedNode[], id: string) {
  for (const p of paragraphs) {
    const groups = groupsOf(p.node);
    const index = groups.findIndex((g) => g.id === id);
    if (index >= 0) return { paragraph: p, groups, index };
  }
  return null;
}

/**
 * Déplace une phrase avant `beforeId` dans le paragraphe `paragraphId` (ou à sa fin si null).
 * La phrase garde son ID et sa mise en forme ; les espaces entre phrases sont rétablis dans
 * les paragraphes touchés. Annulable (historique normal).
 */
export function moveSentence(id: string, paragraphId: string, beforeId: string | null): Command {
  return (state, dispatch) => {
    if (id === beforeId) return false;
    const paragraphs = paragraphsOf(state.doc);
    const source = findSentence(paragraphs, id);
    const target = paragraphs.find((p) => p.id === paragraphId);
    if (!source || !target) return false;

    const moving = source.groups[source.index]!;
    const sourceGroups = source.groups.filter((_, i) => i !== source.index);
    const sameParagraph = source.paragraph.id === target.id;
    const targetGroups = sameParagraph ? sourceGroups : groupsOf(target.node);

    const insertAt =
      beforeId === null ? targetGroups.length : targetGroups.findIndex((g) => g.id === beforeId);
    if (insertAt < 0) return false;
    if (sameParagraph && insertAt === source.index) return false; // déjà à cette place
    const newTarget = [...targetGroups.slice(0, insertAt), moving, ...targetGroups.slice(insertAt)];

    if (dispatch) {
      const replacements = sameParagraph
        ? [{ p: target, groups: newTarget }]
        : [
            { p: source.paragraph, groups: sourceGroups },
            { p: target, groups: newTarget },
          ];
      // Du plus loin au plus proche : les positions des remplacements restants ne bougent pas
      replacements.sort((a, b) => b.p.pos - a.p.pos);
      const tr = state.tr;
      for (const { p, groups } of replacements) {
        tr.replaceWith(
          p.pos + 1,
          p.pos + 1 + p.node.content.size,
          fragmentOf(normalizeSpacing(groups)),
        );
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/** Retire une phrase de son paragraphe (le paragraphe reste, même vide). Annulable. */
export function removeSentence(id: string): Command {
  return (state, dispatch) => {
    const source = findSentence(paragraphsOf(state.doc), id);
    if (!source) return false;
    if (dispatch) {
      const groups = normalizeSpacing(source.groups.filter((_, i) => i !== source.index));
      const p = source.paragraph;
      dispatch(
        state.tr
          .replaceWith(p.pos + 1, p.pos + 1 + p.node.content.size, fragmentOf(groups))
          .scrollIntoView(),
      );
    }
    return true;
  };
}
