# Plume

Outil d'écriture personnel pour structurer sa pensée : planifier (Outline), rédiger un premier jet (Produce), puis réviser phrase par phrase (Rewrite, Reorder). Il tourne en local, pour un seul utilisateur, sans génération de texte par IA.

## Lancement

Prérequis : Node 24+, pnpm (via `corepack enable pnpm`), Docker. Pour la relecture : [Claude Code](https://claude.com/claude-code) installé et connecté (`claude /login`).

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

## Fonctionnalités et raccourcis

| Mode / action        | Accès                                                           | En bref                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Liste des essais     | page d'accueil, barre latérale                                  | tableau triable (nom, étape, mots, modification) ; créer, renommer, dupliquer (notes comprises), supprimer                                                              |
| Étape d'un essai     | colonne « Étape » de la liste ; en-tête de l'essai              | étape de la méthode (Cadrage → Terminé) ; « Étape suivante » pose la question de sortie du guide                                                                        |
| Guide                | barre latérale ; lien « Guide » dans un essai                   | méthode d'écriture : principes, étapes, règles et question de sortie (docs/methode.md)                                                                                  |
| Carnet d'erreurs     | barre latérale ; Ctrl+Alt+E dans un essai                       | erreurs récurrentes (exemple, correction, règle), à surveiller ou acquises ; carnet de départ importable                                                                |
| Relecture (indices)  | bouton « Relire » de l'essai ; panneau Indices (rail de droite) | Claude Code relit la section sous le curseur et pointe les erreurs sans les corriger : phrase soulignée, puis passage, puis règle ; corrigé, ignoré ou ajouté au carnet |
| Plan (Outline)       | rail de gauche                                                  | sections et paragraphes résumés ; glisser-déposer ; Alt+↑/↓ ; Alt+Maj+E replie tout                                                                                     |
| Notes                | rail de droite, Alt+Maj+N                                       | rattachées à l'essai, une section, un paragraphe ou une phrase ; orphelines conservées                                                                                  |
| Produce              | Ctrl+Alt+P, sortie par Échap                                    | plein écran, rien que le texte, compteur discret                                                                                                                        |
| Rewrite              | Ctrl+Alt+W                                                      | variantes d'une phrase, aperçu dans le paragraphe, choix de la variante active                                                                                          |
| Reorder              | Ctrl+Alt+R                                                      | phrases, paragraphes et sections : glisser-déposer et Alt+↑/↓                                                                                                           |
| Save for later       | Ctrl+Alt+L (phrase), Ctrl+Alt+Maj+L (§)                         | le texte part dans une note de l'essai, dans la même transaction que son retrait                                                                                        |
| Export               | menu « Exporter »                                               | Markdown (dans le navigateur, hors ligne possible), Word ou PDF via l'API ; variantes actives seulement                                                                 |
| Structure du texte   | Ctrl+Entrée ; Entrée dans un titre                              | nouvelle section après le paragraphe courant ; passage du titre au texte                                                                                                |
| Afficher les phrases | bouton « Phrases »                                              | colore les phrases détectées (vérifier la segmentation)                                                                                                                 |

**Sauvegarde** : automatique une seconde après la dernière frappe, d'abord dans un brouillon local (IndexedDB) puis vers l'API. Si l'API est injoignable, rien n'est perdu : le brouillon et la file des notes sont renvoyés au retour (last write wins).

## Architecture

```
apps/web           SvelteKit + Svelte 5 (runes), Tailwind 4, TipTap (ProseMirror)
apps/api           NestJS 12, Mongoose, docx, pdfkit
apps/mcp           serveur MCP de Plume (relecture) : lire une section, ajouter un indice
packages/shared    schémas Zod, types, segmentation et réconciliation des phrases,
                   applyOps (application des modifications), export Markdown
docs/ux-reference  captures de référence pour l'interface
```

- **IDs de phrase** : un mark ProseMirror `sentence{id}` posé sur le texte ; la segmentation (`Intl.Segmenter`) tourne après chaque pause de frappe et réconcilie les IDs (position + similarité du texte).
- **Sauvegarde** : le client envoie des lots d'opérations ciblées (`POST /api/essays/:id/ops`) ; l'API relit l'essai, applique la même fonction `applyOps` que le client, revalide et réécrit dans une transaction.
- **API** : `/api/essays` (CRUD, `/duplicate`, `/ops`, `/export?format=md|docx|pdf`), `/api/notes` (liste, `PUT` idempotent, suppression), `/api/mistakes` (liste, `PUT` idempotent, suppression, `POST /starter`), `/api/hints` (liste, ajout validé, `PATCH` niveau/statut), `POST /api/essays/:id/reviews` et `GET /api/reviews/:id` (relecture).
- `@plume/shared` est compilé dans `dist/` (ESM) et consommé par le front et l'API. Les scripts racine le compilent avant `dev`, `test` et `typecheck`.
- MongoDB tourne en replica set à un nœud pour disposer des transactions.

## Modèle de données

Quatre collections. Tous les IDs sont des chaînes préfixées générées côté client (`es_…`, `sc_…`, `pg_…`, `st_…`, `vr_…`, `nt_…`, `er_…`, `hn_…`), ce qui permet de créer hors ligne de façon idempotente.

- `essays` : un document par essai, avec sa structure embarquée
  `sections[] > paragraphs[] > sentences[]`. Chaque phrase a un ID stable et une liste de variantes (`variants[]`, `activeVariantId`), chacune en morceaux de texte formatés (`runs: [{ text, marks }]`). Chaque essai a aussi une étape de la méthode (`stage` : `cadrage`, `outline`, `produce`, `rewrite`, `reorder`, `relecture`, `done` ; un essai enregistré avant ce champ est lu au cadrage). Index : `{ ownerId, updatedAt }`.
- `notes` : notes en markdown, rattachées à une cible `{ kind: essay | section | paragraph | sentence, id, excerpt }`. Une note dont la cible n'existe plus est signalée « orpheline » à la lecture, sans jamais être supprimée. Index : `{ essayId, target.kind, target.id }` et `{ essayId, updatedAt }`.

- `mistakes` : le carnet d'erreurs, propre à l'auteur et non à un essai. Chaque entrée a une catégorie (liste partagée dans `@plume/shared`, reprise de `docs/methode.md`), un exemple, une correction, une règle, un statut (`active` ou `learned`) et, si elle vient de l'éditeur, l'essai d'origine. Index : `{ ownerId, createdAt }`.

- `hints` : les indices de relecture, rattachés à une phrase (`sentenceId`) : catégorie, passage cité, question, explication, niveau révélé (1 à 3) et statut (`open`, `fixed`, `dismissed`). Index : `{ essayId, createdAt }`.

Chaque document porte `ownerId: "me"` pour pouvoir ajouter une authentification sans migration. Le détail des choix est dans [DECISIONS.md](DECISIONS.md).

## Relecture par Claude Code

Le bouton « Relire » ne passe pas par l'API Anthropic (facturée au token) : l'API de Plume lance Claude Code en mode non interactif, avec le compte connecté sur la machine, donc le quota de ton abonnement.

```
bouton « Relire » → POST /api/essays/:id/reviews
  → claude -p … --mcp-config {plume} --strict-mcp-config --tools "" --allowedTools mcp__plume
      → serveur MCP apps/mcp (limité à la section relue) : get_section, get_carnet, add_hint
          → POST /api/hints : checkHint refuse tout indice qui donne la correction (422)
  → le front suit GET /api/reviews/:id puis recharge les indices
```

- `ANTHROPIC_API_KEY` et `ANTHROPIC_AUTH_TOKEN` sont retirées de l'environnement de `claude` : il ne peut pas basculer sur une facturation au token. Pas de `--bare` non plus (ce mode n'accepte qu'une clé d'API).
- Le modèle n'a aucun outil intégré (ni fichiers, ni shell) : seulement les trois outils du serveur MCP de Plume.
- Le garde-fou « pas de réécriture » est appliqué par l'API (`checkHint` dans `@plume/shared`), pas par la consigne : un indice qui cite une forme corrigée, un mot corrigé ou une phrase réécrite est refusé, et le motif est renvoyé au modèle.
- Les tests utilisent un faux `claude` (`apps/api/scripts/fake-claude.cjs`) qui passe par le vrai serveur MCP : aucun appel à Claude en test.
