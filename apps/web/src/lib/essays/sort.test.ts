import { describe, expect, it } from 'vitest';
import type { EssaySummary } from '@plume/shared';
import { DEFAULT_SORT, sortEssays, toggleSort } from './sort.js';

const essay = (id: string, over: Partial<EssaySummary>): EssaySummary => ({
  id,
  title: id,
  stage: 'cadrage',
  wordCount: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...over,
});

const a = essay('a', {
  title: 'Écrire',
  stage: 'rewrite',
  wordCount: 300,
  updatedAt: '2026-12-01T10:00:00.000Z',
});
const b = essay('b', {
  title: 'dette',
  stage: 'done',
  wordCount: 50,
  updatedAt: '2026-12-03T10:00:00.000Z',
});
const c = essay('c', {
  title: '',
  stage: 'outline',
  wordCount: 1200,
  updatedAt: '2026-12-02T10:00:00.000Z',
});
const ids = (list: EssaySummary[]) => list.map((e) => e.id);

describe('sortEssays', () => {
  it('trie par défaut du plus récent au plus ancien', () => {
    expect(ids(sortEssays([a, b, c], DEFAULT_SORT))).toEqual(['b', 'c', 'a']);
  });

  it('trie les étapes dans l’ordre de la méthode', () => {
    expect(ids(sortEssays([a, b, c], { key: 'stage', dir: 'asc' }))).toEqual(['c', 'a', 'b']);
  });

  it('trie les titres sans tenir compte des accents ni de la casse, « Sans titre » compris', () => {
    expect(ids(sortEssays([a, b, c], { key: 'title', dir: 'asc' }))).toEqual(['b', 'a', 'c']);
  });

  it('trie par nombre de mots', () => {
    expect(ids(sortEssays([a, b, c], { key: 'wordCount', dir: 'desc' }))).toEqual(['c', 'a', 'b']);
  });
});

describe('toggleSort', () => {
  it('inverse le sens sur la même colonne, sens naturel sur une autre', () => {
    expect(toggleSort(DEFAULT_SORT, 'updatedAt')).toEqual({ key: 'updatedAt', dir: 'asc' });
    expect(toggleSort(DEFAULT_SORT, 'title')).toEqual({ key: 'title', dir: 'asc' });
    expect(toggleSort(DEFAULT_SORT, 'wordCount')).toEqual({ key: 'wordCount', dir: 'desc' });
  });
});
