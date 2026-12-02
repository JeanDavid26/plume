import { describe, expect, it } from 'vitest';
import { formatRelativeDate, formatWordCount } from './format.js';

const now = new Date('2026-12-02T12:00:00.000Z');
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

describe('formatRelativeDate', () => {
  it('formate les dates récentes en relatif', () => {
    expect(formatRelativeDate(ago(10_000), now)).toBe('à l’instant');
    expect(formatRelativeDate(ago(5 * 60_000), now)).toBe('il y a 5 minutes');
    expect(formatRelativeDate(ago(3 * 3_600_000), now)).toBe('il y a 3 heures');
    expect(formatRelativeDate(ago(26 * 3_600_000), now)).toBe('hier');
  });

  it('affiche une date au-delà d’une semaine', () => {
    expect(formatRelativeDate('2026-11-12T09:00:00.000Z', now)).toBe('12 nov. 2026');
  });
});

describe('formatWordCount', () => {
  it('accorde et sépare les milliers', () => {
    expect(formatWordCount(0)).toBe('0 mot');
    expect(formatWordCount(1)).toBe('1 mot');
    expect(formatWordCount(1234)).toBe('1 234 mots');
  });
});
