import { describe, expect, it, vi } from 'vitest';
import { describeHealth, fetchHealth } from './health.js';

describe('describeHealth', () => {
  it('distingue API injoignable, base indisponible et tout disponible', () => {
    expect(describeHealth(null)).toBe('API injoignable');
    expect(describeHealth({ status: 'ok', db: 'down' })).toBe('Base indisponible');
    expect(describeHealth({ status: 'ok', db: 'up' })).toBe('API et base disponibles');
  });
});

describe('fetchHealth', () => {
  it('renvoie null si la requête échoue', async () => {
    const failing = vi.fn().mockRejectedValue(new Error('offline'));
    expect(await fetchHealth(failing)).toBeNull();
  });

  it('renvoie le statut JSON sinon', async () => {
    const ok = vi.fn().mockResolvedValue(Response.json({ status: 'ok', db: 'up' }));
    expect(await fetchHealth(ok)).toEqual({ status: 'ok', db: 'up' });
  });
});
