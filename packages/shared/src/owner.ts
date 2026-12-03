/**
 * Propriétaire des documents : l'identifiant de l'utilisateur connecté.
 *
 * Avant l'authentification, tout appartenait à « me ». Cette valeur reste acceptée le temps
 * de la migration : les documents de « me » reviennent au premier compte créé.
 */
export const LEGACY_OWNER_ID = 'me' as const;

/** Identifiant d'utilisateur (`us_…`), ou « me » pour les documents pas encore migrés. */
export type OwnerId = string;
