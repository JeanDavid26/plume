// API communes à Node 24 et aux navigateurs. Déclarées ici plutôt que via @types/node
// ou la lib DOM pour que le code partagé ne dépende d'aucun environnement en particulier.
declare function structuredClone<T>(value: T): T;
declare const crypto: { getRandomValues<T extends ArrayBufferView>(array: T): T };
