// Application locale à page unique : pas de rendu serveur. Les appels à /api passent par
// le proxy Vite, et l'état local (IndexedDB) n'existe que dans le navigateur.
export const ssr = false;
