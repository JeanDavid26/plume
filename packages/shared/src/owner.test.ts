import { describe, expect, it } from 'vitest';
import { OWNER_ID } from './owner.js';

describe('OWNER_ID', () => {
  it('vaut "me" tant que l’authentification n’existe pas', () => {
    expect(OWNER_ID).toBe('me');
  });
});
