import { describe, expect, it } from 'vitest';
import { newId } from './ids.js';
import { LEGACY_OWNER_ID } from './owner.js';
import { OwnerIdSchema, UserId } from './schemas/common.js';

describe('OwnerIdSchema', () => {
  it('accepte un identifiant d’utilisateur', () => {
    const id = newId('user');
    expect(id).toMatch(/^us_/);
    expect(UserId.safeParse(id).success).toBe(true);
    expect(OwnerIdSchema.safeParse(id).success).toBe(true);
  });

  it('accepte encore « me » (documents d’avant l’authentification)', () => {
    expect(LEGACY_OWNER_ID).toBe('me');
    expect(OwnerIdSchema.safeParse('me').success).toBe(true);
  });

  it('refuse le reste', () => {
    expect(OwnerIdSchema.safeParse('quelqu-un').success).toBe(false);
    expect(OwnerIdSchema.safeParse('es_abcdefgh1234').success).toBe(false);
  });
});
