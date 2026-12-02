/**
 * Propriétaire unique des documents tant qu'il n'y a pas d'authentification.
 * Stocké sur chaque document pour permettre d'ajouter l'auth sans migration.
 */
export const OWNER_ID = 'me' as const;
export type OwnerId = typeof OWNER_ID;
