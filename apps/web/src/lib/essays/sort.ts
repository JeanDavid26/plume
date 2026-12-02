import { ESSAY_STAGES, type EssaySummary } from '@plume/shared';
import { UNTITLED } from '../format.js';

export type SortKey = 'title' | 'stage' | 'wordCount' | 'updatedAt';
export interface Sort {
  key: SortKey;
  dir: 'asc' | 'desc';
}

/** Tri par défaut : les plus récents d'abord. */
export const DEFAULT_SORT: Sort = { key: 'updatedAt', dir: 'desc' };

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

const compare: Record<SortKey, (a: EssaySummary, b: EssaySummary) => number> = {
  title: (a, b) => collator.compare(a.title || UNTITLED, b.title || UNTITLED),
  // Ordre de la méthode, pas l'ordre alphabétique des libellés
  stage: (a, b) => ESSAY_STAGES.indexOf(a.stage) - ESSAY_STAGES.indexOf(b.stage),
  wordCount: (a, b) => a.wordCount - b.wordCount,
  updatedAt: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
};

export function sortEssays(essays: readonly EssaySummary[], sort: Sort): EssaySummary[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  // À égalité, le plus récent d'abord
  return [...essays].sort((a, b) => sign * compare[sort.key](a, b) || compare.updatedAt(b, a));
}

/** Clic sur un en-tête : inverse le sens sur la même colonne, sinon un sens naturel. */
export function toggleSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'title' || key === 'stage' ? 'asc' : 'desc' };
}
