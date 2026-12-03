import { describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '@plume/shared';
import { ApiError } from '../api/client.js';
import { loadSession, loginUrl, safeReturnTo, session } from './session.svelte.js';

const ada: CurrentUser = {
  id: 'us_ada000000001',
  provider: 'github',
  name: 'Ada',
  email: null,
  avatarUrl: null,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('loadSession', () => {
  it('connecté : l’utilisateur de l’API', async () => {
    const fetchFn = vi.fn(async () => json(ada));
    expect(await loadSession(fetchFn)).toEqual({ status: 'signed-in', user: ada, offline: false });
    expect(fetchFn).toHaveBeenCalledWith('/api/auth/me', expect.anything());
    expect(session.user).toEqual(ada);
  });

  it('pas de session : déconnecté', async () => {
    const result = await loadSession(async () => json({ message: 'Connexion requise' }, 401));
    expect(result).toEqual({ status: 'signed-out' });
    expect(session.user).toBeNull();
  });

  it('API injoignable sans utilisateur connu sur ce navigateur : déconnecté', async () => {
    const result = await loadSession(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(result).toEqual({ status: 'signed-out' });
  });

  it('erreur serveur : remontée telle quelle', async () => {
    await expect(loadSession(async () => json({ message: 'Boum' }, 500))).rejects.toThrow('Boum');
  });
});

describe('retour après connexion', () => {
  it('n’accepte qu’un chemin interne', () => {
    expect(safeReturnTo('/essays/es_x')).toBe('/essays/es_x');
    for (const bad of [null, '', 'https://evil.test', '//evil.test', '/\\evil', '/login?x=1'])
      expect(safeReturnTo(bad)).toBe('/');
  });

  it('construit l’adresse de la page de connexion', () => {
    expect(loginUrl('/')).toBe('/login');
    expect(loginUrl('/carnet?x=1')).toBe('/login?returnTo=%2Fcarnet%3Fx%3D1');
  });
});

describe('ApiError', () => {
  it('une session expirée se réessaie, un refus non', () => {
    expect(new ApiError(401, '').isRetryable).toBe(true);
    expect(new ApiError(0, '').isRetryable).toBe(true);
    expect(new ApiError(503, '').isRetryable).toBe(true);
    expect(new ApiError(404, '').isRetryable).toBe(false);
    expect(new ApiError(422, '').isRetryable).toBe(false);
  });
});
