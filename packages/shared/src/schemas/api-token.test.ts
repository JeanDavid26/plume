import { describe, expect, it } from 'vitest';
import { newId } from '../ids.js';
import {
  ApiToken,
  apiTokenHint,
  CreateApiTokenRequest,
  CreatedApiToken,
  isPersonalToken,
} from './api-token.js';

const token = 'plume_AbCdEf1234567890abcdefghijklmnopqrstuvwxyz';

describe('jetons personnels', () => {
  it('valide un jeton, et le jeton complet seulement à la création', () => {
    const listed = {
      id: newId('token'),
      name: 'Portable',
      hint: apiTokenHint(token),
      createdAt: '2026-12-03T10:00:00.000Z',
      lastUsedAt: null,
    };
    expect(listed.id).toMatch(/^tk_/);
    expect(listed.hint).toBe('plume_AbCdEf');
    expect(ApiToken.parse(listed)).toEqual(listed);
    expect(CreatedApiToken.parse({ ...listed, token }).token).toBe(token);
    // Zod retire le jeton complet d'un jeton listé
    expect(ApiToken.parse({ ...listed, token })).not.toHaveProperty('token');
  });

  it('exige un nom non vide et pas trop long', () => {
    expect(CreateApiTokenRequest.parse({ name: '  Portable  ' })).toEqual({ name: 'Portable' });
    expect(CreateApiTokenRequest.safeParse({ name: '   ' }).success).toBe(false);
    expect(CreateApiTokenRequest.safeParse({ name: 'x'.repeat(61) }).success).toBe(false);
  });

  it('distingue un jeton personnel d’un jeton de relecture interne', () => {
    expect(isPersonalToken(token)).toBe(true);
    expect(isPersonalToken('plume_')).toBe(false);
    expect(isPersonalToken('AbCdEf1234567890')).toBe(false);
  });
});
