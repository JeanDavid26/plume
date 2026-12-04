# Plume

Outil d'écriture personnel pour structurer sa pensée : planifier (Outline), rédiger un premier jet (Produce), puis réviser phrase par phrase (Rewrite, Reorder). Il tourne en local, avec des comptes (connexion GitHub ou Google), sans génération de texte par IA.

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

| Script           | Rôle                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`      | Vitest (shared, web) + Jest (api)                                                                                   |
| `pnpm test:e2e`  | Playwright sur le build de production (Chrome du système, API sur Mongo en mémoire, sans Docker, connexion de test) |
| `pnpm typecheck` | `tsc` (shared, api) + `svelte-check` (web)                                                                          |
| `pnpm lint`      | ESLint + vérification Prettier                                                                                      |
| `pnpm format`    | Prettier en écriture                                                                                                |
| `pnpm db:down`   | arrête MongoDB (les données restent dans le volume)                                                                 |

Variables d'environnement : voir `.env.example` (à copier en `.env`). Pour te connecter, il faut au moins un fournisseur configuré (section suivante).

## Déploiement

Images Docker (`apps/api/Dockerfile`, `apps/web/Dockerfile`) construites et publiées sur GHCR par GitHub Actions (`.github/workflows/ci.yml`, après les tests), puis déployées sur le VPS derrière le nginx de l'hôte. Marche à suivre : [deploy/README.md](deploy/README.md).

## Connexion (GitHub, Google)

Plume ne gère pas de mots de passe : on se connecte avec un compte GitHub ou Google. Le premier compte qui se connecte récupère les essais, notes, indices et le carnet créés avant l'ajout des comptes. Les comptes suivants commencent vides, et chaque compte ne voit que ses données.

Un fournisseur sans identifiants n'apparaît pas sur la page de connexion : configure l'un des deux, ou les deux. Un même email chez GitHub et chez Google donne deux comptes distincts.

L'adresse de retour (callback) passe par le front, que le proxy Vite relaie vers l'API : `http://localhost:5173/api/auth/<github|google>/callback`. Si le front tourne ailleurs, renseigne `PLUME_PUBLIC_URL` et déclare l'adresse correspondante chez le fournisseur.

**GitHub**

1. GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App** (https://github.com/settings/applications/new).
2. Homepage URL : `http://localhost:5173` ; Authorization callback URL : `http://localhost:5173/api/auth/github/callback`.
3. Copie le **Client ID**, puis **Generate a new client secret** et copie le secret (affiché une seule fois).

**Google**

1. Dans https://console.cloud.google.com, crée un projet, puis ouvre **Google Auth Platform** (anciennement « Écran de consentement OAuth »).
2. Renseigne le nom de l'application et ton email ; audience **Externe**. En mode test, ajoute ton adresse Gmail dans les **utilisateurs test** : seuls eux peuvent se connecter.
3. **Clients** → **Créer un client** → type **Application Web** ; URI de redirection autorisé : `http://localhost:5173/api/auth/google/callback`.
4. Copie l'**ID client** et le **code secret du client**.

**Dans `.env`** (à la racine), puis relance `pnpm dev` :

```bash
GITHUB_CLIENT_ID=…
GITHUB_CLIENT_SECRET=…
GOOGLE_CLIENT_ID=…
GOOGLE_CLIENT_SECRET=…
```

Les secrets restent dans `.env`, ignoré par git. La session dure 30 jours (`PLUME_SESSION_TTL_DAYS`) dans un cookie `httpOnly` ; « Se déconnecter » est dans le menu du compte, en haut à droite.

## Accès Claude (ton propre Claude Code)

Chacun peut brancher son propre Claude Code sur Plume : Claude lit tes essais et ton carnet et te laisse des indices dans le panneau Indices, avec ton abonnement. Il ne peut ni modifier ton texte, ni donner la correction (Plume refuse tout indice qui la contient).

1. Dans Plume : menu du compte (avatar en haut à droite) → **Accès Claude** → nomme un jeton (« Portable ») → **Créer un jeton**. Il n'est affiché qu'une fois.
2. Dans un terminal, lance la commande affichée sous le jeton :

   ```bash
   claude mcp add --transport http plume http://localhost:5173/api/mcp --header "Authorization: Bearer plume_…"
   ```

   L'adresse est celle de ton instance (`https://ton-domaine/api/mcp` une fois déployée).

3. Dans Claude Code, demande par exemple : « Relis la section Constat de mon essai La dette dans Plume ». Claude utilise les outils `list_essays`, `get_outline`, `get_section`, `get_carnet` et `add_hint`.
4. Dans Plume, ouvre l'essai : les indices sont dans le panneau Indices (rechargé au retour sur l'onglet, ou avec « Actualiser »).

Un jeton donne accès à tous tes essais, en lecture, plus l'ajout d'indices ; rien d'autre (ni modification, ni suppression, ni gestion des jetons). Révoque-le depuis la même page s'il fuit ou si tu changes d'appareil. Les connecteurs de claude.ai et de Claude Desktop, qui exigent OAuth, ne sont pas encore pris en charge.

**En production**, mets `PLUME_SERVER_REVIEW=0` : le bouton « Relire » (Claude Code lancé sur le serveur, avec le compte qui y est connecté) disparaît, et chacun passe par son propre Claude.

## Fonctionnalités et raccourcis

| Mode / action        | Accès                                                                                              | En bref                                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Liste des essais     | page d'accueil, barre latérale                                                                     | tableau triable (nom, étape, mots, modification) ; créer, renommer, dupliquer (notes comprises), supprimer                                               |
| Étape d'un essai     | colonne « Étape » de la liste ; en-tête de l'essai                                                 | étape de la méthode (Cadrage → Terminé) ; « Étape suivante » pose la question de sortie du guide                                                         |
| Guide                | barre latérale ; lien « Guide » dans un essai                                                      | méthode d'écriture : principes, étapes, règles et question de sortie (docs/methode.md)                                                                   |
| Carnet d'erreurs     | barre latérale ; Ctrl+Alt+E dans un essai                                                          | erreurs récurrentes (exemple, correction, règle), à surveiller ou acquises ; carnet de départ importable                                                 |
| Relecture (indices)  | bouton « Relire » de l'essai, ou ton Claude Code (Accès Claude) ; panneau Indices (rail de droite) | Claude Code relit une section et pointe les erreurs sans les corriger : phrase soulignée, puis passage, puis règle ; corrigé, ignoré ou ajouté au carnet |
| Plan (Outline)       | rail de gauche                                                                                     | sections et paragraphes résumés ; glisser-déposer ; Alt+↑/↓ ; Alt+Maj+E replie tout                                                                      |
| Notes                | rail de droite, Alt+Maj+N                                                                          | rattachées à l'essai, une section, un paragraphe ou une phrase ; orphelines conservées                                                                   |
| Produce              | Ctrl+Alt+P, sortie par Échap                                                                       | plein écran, rien que le texte, compteur discret                                                                                                         |
| Rewrite              | Ctrl+Alt+W                                                                                         | variantes d'une phrase, aperçu dans le paragraphe, choix de la variante active                                                                           |
| Reorder              | Ctrl+Alt+R                                                                                         | phrases, paragraphes et sections : glisser-déposer et Alt+↑/↓                                                                                            |
| Save for later       | Ctrl+Alt+L (phrase), Ctrl+Alt+Maj+L (§)                                                            | le texte part dans une note de l'essai, dans la même transaction que son retrait                                                                         |
| Export               | menu « Exporter »                                                                                  | Markdown (dans le navigateur, hors ligne possible), Word ou PDF via l'API ; variantes actives seulement                                                  |
| Structure du texte   | Ctrl+Entrée ; Entrée dans un titre                                                                 | nouvelle section après le paragraphe courant ; passage du titre au texte                                                                                 |
| Afficher les phrases | bouton « Phrases »                                                                                 | colore les phrases détectées (vérifier la segmentation)                                                                                                  |

**Sauvegarde** : automatique une seconde après la dernière frappe, d'abord dans un brouillon local (IndexedDB, une base par compte) puis vers l'API. Si l'API est injoignable ou la session expirée, rien n'est perdu : le brouillon et la file des notes sont renvoyés au retour ou après reconnexion (last write wins).

## Architecture

```
apps/web           SvelteKit + Svelte 5 (runes), Tailwind 4, TipTap (ProseMirror)
apps/api           NestJS 12, Mongoose, docx, pdfkit ; serveur MCP de Plume (/api/mcp)
packages/shared    schémas Zod, types, segmentation et réconciliation des phrases,
                   applyOps (application des modifications), export Markdown
docs/ux-reference  captures de référence pour l'interface
```

- **IDs de phrase** : un mark ProseMirror `sentence{id}` posé sur le texte ; la segmentation (`Intl.Segmenter`) tourne après chaque pause de frappe et réconcilie les IDs (position + similarité du texte).
- **Sauvegarde** : le client envoie des lots d'opérations ciblées (`POST /api/essays/:id/ops`) ; l'API relit l'essai, applique la même fonction `applyOps` que le client, revalide et réécrit dans une transaction.
- **Authentification** : OAuth (code + `state` + PKCE) écrit à la main, session en base avec cookie `httpOnly` `SameSite=Lax`. Un garde global exige une session sur toutes les routes sauf `/api/health` et `/api/auth/*` ; chaque service filtre sur l'utilisateur connecté (l'essai d'un autre compte répond 404).
- **API** : `/api/auth` (`providers`, `<fournisseur>/start`, `<fournisseur>/callback`, `me`, `logout`), `/api/essays` (CRUD, `/duplicate`, `/ops`, `/export?format=md|docx|pdf`), `/api/notes` (liste, `PUT` idempotent, suppression), `/api/mistakes` (liste, `PUT` idempotent, suppression, `POST /starter`), `/api/hints` (liste, ajout validé, `PATCH` niveau/statut), `POST /api/essays/:id/reviews` et `GET /api/reviews/:id` (relecture côté serveur), `GET /api/features`, `/api/tokens` (jetons personnels : liste, création, révocation ; session obligatoire), `POST /api/mcp` (serveur MCP, authentifié par jeton).
- `@plume/shared` est compilé dans `dist/` (ESM) et consommé par le front et l'API. Les scripts racine le compilent avant `dev`, `test` et `typecheck`.
- MongoDB tourne en replica set à un nœud pour disposer des transactions.

## Modèle de données

Les données de l'auteur tiennent en quatre collections, plus celles des comptes. Tous les IDs sont des chaînes préfixées générées côté client (`es_…`, `sc_…`, `pg_…`, `st_…`, `vr_…`, `nt_…`, `er_…`, `hn_…` ; `us_…` pour les comptes, créé par l'API), ce qui permet de créer hors ligne de façon idempotente.

- `essays` : un document par essai, avec sa structure embarquée
  `sections[] > paragraphs[] > sentences[]`. Chaque phrase a un ID stable et une liste de variantes (`variants[]`, `activeVariantId`), chacune en morceaux de texte formatés (`runs: [{ text, marks }]`). Chaque essai a aussi une étape de la méthode (`stage` : `cadrage`, `outline`, `produce`, `rewrite`, `reorder`, `relecture`, `done` ; un essai enregistré avant ce champ est lu au cadrage). Index : `{ ownerId, updatedAt }`.
- `notes` : notes en markdown, rattachées à une cible `{ kind: essay | section | paragraph | sentence, id, excerpt }`. Une note dont la cible n'existe plus est signalée « orpheline » à la lecture, sans jamais être supprimée. Index : `{ essayId, target.kind, target.id }` et `{ essayId, updatedAt }`.

- `mistakes` : le carnet d'erreurs, propre à l'auteur et non à un essai. Chaque entrée a une catégorie (liste partagée dans `@plume/shared`, reprise de `docs/methode.md`), un exemple, une correction, une règle, un statut (`active` ou `learned`) et, si elle vient de l'éditeur, l'essai d'origine. Index : `{ ownerId, createdAt }`.

- `hints` : les indices de relecture, rattachés à une phrase (`sentenceId`) : catégorie, passage cité, question, explication, niveau révélé (1 à 3) et statut (`open`, `fixed`, `dismissed`). Index : `{ essayId, createdAt }`.

- `users` : un compte par identité chez un fournisseur (`provider`, `providerUserId`, index unique), avec nom, email et avatar mis à jour à chaque connexion.
- `sessions` : empreinte SHA-256 du jeton de session (jamais le jeton), utilisateur et expiration (index TTL). `oauth_states` : connexions en cours (10 minutes, usage unique). `migrations` : marqueur de la reprise des données d'avant les comptes.
- `api_tokens` : jetons personnels (Accès Claude) : nom, empreinte SHA-256 (jamais le jeton), 12 premiers caractères pour les reconnaître, création et dernière utilisation.

Chaque document de l'auteur porte `ownerId`, l'ID de son compte. Les documents créés avant les comptes portaient `"me"` : ils reviennent au premier compte créé. Le détail des choix est dans [DECISIONS.md](DECISIONS.md).

## Relecture par Claude Code

Le bouton « Relire » ne passe pas par l'API Anthropic (facturée au token) : l'API de Plume lance Claude Code en mode non interactif, avec le compte connecté sur la machine, donc le quota de ton abonnement.

```
bouton « Relire » → POST /api/essays/:id/reviews
  → claude -p … --mcp-config {plume} --strict-mcp-config --tools "" --allowedTools mcp__plume
      → serveur MCP /api/mcp (HTTP, jeton limité à la section relue) : get_section, get_carnet, add_hint
          → POST /api/hints : checkHint refuse tout indice qui donne la correction (422)
  → le front suit GET /api/reviews/:id puis recharge les indices
```

- `ANTHROPIC_API_KEY` et `ANTHROPIC_AUTH_TOKEN` sont retirées de l'environnement de `claude` : il ne peut pas basculer sur une facturation au token. Pas de `--bare` non plus (ce mode n'accepte qu'une clé d'API).
- Le modèle n'a aucun outil intégré (ni fichiers, ni shell) : seulement les outils du serveur MCP de Plume.
- Claude Code s'authentifie auprès du serveur MCP avec un jeton que l'API crée pour la relecture : il agit pour l'auteur, seulement sur l'essai et la section relus, et il est révoqué à la fin.
- Le garde-fou « pas de réécriture » est appliqué par l'API (`checkHint` dans `@plume/shared`), pas par la consigne : un indice qui cite une forme corrigée, un mot corrigé ou une phrase réécrite est refusé, et le motif est renvoyé au modèle.
- Les tests utilisent un faux `claude` (`apps/api/scripts/fake-claude.cjs`) qui passe par le vrai serveur MCP : aucun appel à Claude en test.
