# Plume

Outil d'écriture personnel pour structurer sa pensée : planifier (Outline), rédiger un premier jet (Produce), puis réviser phrase par phrase (Rewrite, Reorder). Il tourne en local, pour un seul utilisateur, sans génération de texte par IA.

## Lancement

Prérequis : Node 24+, pnpm (via `corepack enable pnpm`), Docker.

```bash
pnpm install
pnpm dev          # démarre MongoDB (docker compose), l'API et le front
```

- Front : http://localhost:5173
- API : http://localhost:3000/api (le front y accède via le proxy Vite sur `/api`)
- MongoDB : `mongodb://localhost:27017/plume?replicaSet=rs0&directConnection=true`

`pnpm dev` utilise le contexte Docker courant. Si Docker Desktop n'est pas lancé, utilise le moteur système :

```bash
DOCKER_CONTEXT=default pnpm dev
```

Autres scripts racine :

| Script           | Rôle                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `pnpm test`      | Vitest (shared, web) + Jest (api)                                                                |
| `pnpm test:e2e`  | Playwright sur le build de production (Chrome du système, API sur Mongo en mémoire, sans Docker) |
| `pnpm typecheck` | `tsc` (shared, api) + `svelte-check` (web)                                                       |
| `pnpm lint`      | ESLint + vérification Prettier                                                                   |
| `pnpm format`    | Prettier en écriture                                                                             |
| `pnpm db:down`   | arrête MongoDB (les données restent dans le volume)                                              |

Variables d'environnement optionnelles : voir `.env.example` (à copier en `.env`).

## Architecture

```
apps/web         SvelteKit + Svelte 5 (runes), Tailwind 4, TipTap
apps/api         NestJS 12, Mongoose
packages/shared  schémas Zod + types partagés (source de vérité des DTO)
docs/ux-reference  captures de référence pour l'interface
```

- `@plume/shared` est compilé dans `dist/` (ESM) et consommé par le front et l'API. Les scripts racine le compilent avant `dev`, `test` et `typecheck`.
- MongoDB tourne en replica set à un nœud pour disposer des transactions.

## Modèle de données

Deux collections. Tous les IDs sont des chaînes générées côté client (nanoid préfixé), ce qui permet de créer hors ligne de façon idempotente.

- `essays` : un document par essai, avec sa structure embarquée
  `sections[] > paragraphs[] > sentences[]`. Chaque phrase a un ID stable et une liste de variantes (`variants[]`, `activeVariantId`).
- `notes` : notes en markdown, rattachées à une cible `{ kind: essay | section | paragraph | sentence, id }`. Une note dont la cible n'existe plus est signalée « orpheline » à la lecture, sans jamais être supprimée.

Chaque document porte `ownerId: "me"` pour pouvoir ajouter une authentification sans migration. Le détail du modèle et les choix associés sont dans [DECISIONS.md](DECISIONS.md).
