import { session } from './session.svelte.js';

/** Compte connecté, pour nommer ses bases locales. Erreur si personne n'est connecté. */
export function currentUserId(): string {
  const id = session.user?.id;
  if (!id) throw new Error('Aucun utilisateur connecté');
  return id;
}
