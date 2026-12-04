# Décisions

Choix pris en cours de route, avec leur raison. Les décisions structurelles ont été validées avant d'être appliquées.

## Validées

- **IDs de phrase portés par un mark ProseMirror** `sentence{id}` (`inclusive: true`). Les IDs voyagent avec le texte (copier-coller, drag, undo) sans les problèmes d'édition d'un node inline. La re-segmentation (`Intl.Segmenter`, debounce ~300 ms) passe par des transactions hors historique. Les IDs dupliqués (copier-coller interne, `splitBlock`) sont régénérés.
- **Réconciliation** : chevauchement des anciens IDs par segment (position exacte grâce aux marks), puis similarité de texte contre les phrases supprimées récemment, sinon un nouvel ID.
- **Structure embarquée dans le document `essays`** plutôt qu'une collection par niveau : un essai reste très loin de la limite de 16 Mo.
- **Sauvegardes par lots d'opérations ciblées** (`setStructure`, `setParagraph`, `addVariant`, …) via `POST /essays/:id/ops`, appliquées par une fonction pure `applyOps` partagée entre le front et l'API, dans une transaction Mongo.
- **Statut « orpheline » des notes calculé à la lecture**, jamais stocké : un undo qui fait revenir la cible rattache la note tout seul.
- **Mise en forme inline (gras, italique, souligné)** : chaque variante est stockée en `runs: [{ text, marks }]`.
- **Les notes gardent un extrait de leur cible** (`target.excerpt`) pour qu'une note orpheline garde son contexte.

## Choix par défaut (étape 0)

- **TypeScript 6.0** et non 7 : svelte-check et typescript-eslint ne supportent pas encore TypeScript 7.
- **API en CommonJS**, comme le template officiel NestJS 12 (les paquets Nest sont ESM et chargés via `require(esm)`). Jest tourne avec `--experimental-vm-modules`, comme dans ce template.
- **`@plume/shared` consommé depuis `dist/`** (compilé en ESM) plutôt que depuis les sources : une seule résolution pour Vite, Nest et Jest. Les scripts racine le compilent avant `dev`, `test` et `typecheck`.
- **ESLint + Prettier pour tout le monorepo** (le template Nest propose oxlint) : une seule configuration, qui gère aussi les fichiers Svelte.
- **Proxy Vite `/api` vers l'API** : pas de CORS à configurer.
- **`adapter-node`** pour SvelteKit : usage local, `node build` suffit.
- **`@parcel/watcher` sans script d'installation** (`allowBuilds: false`) : dépendance optionnelle de Jest, livrée avec des binaires précompilés.
- **Section dont le titre peut être vide** (introduction sans titre) ; un essai a toujours au moins une section.
- **Résumé d'un paragraphe dans l'Outline** : sa première phrase tronquée, sans champ éditable.
- **Suppression d'un essai définitive**, avec ses notes, après confirmation.
- **Les variantes d'une phrase supprimée disparaissent avec elle** ; les notes liées deviennent orphelines.
- **Undo/redo** : celui de ProseMirror, limité à la session.

## Choix par défaut (étape 1 : modèle partagé)

- **Score de réconciliation** = 0,7 × similarité (Dice sur bigrammes) au dernier texte connu de la phrase + 0,3 × part du segment couverte par l'ID. La similarité évite qu'une phrase tapée en tête de paragraphe, qui hérite du mark de la suivante, lui vole son ID. Seuil de résurrection depuis le cimetière : 0,6.
- **Correctifs de segmentation pour le français** : `Intl.Segmenter` ne coupe pas après « … » suivi d'une majuscule, et laisse un guillemet fermant précédé d'une espace (`« non. »`) en tête de la phrase suivante. Les deux cas sont corrigés après segmentation. Les abréviations (« M. Dupont ») restent coupées, comme le fait `Intl.Segmenter`.
- **ID de la première variante dérivé de l'ID de la phrase** (`st_X` → `vr_X`) : le client et le serveur obtiennent le même résultat en appliquant les mêmes opérations, sans échanger d'ID.
- **Opération `updateVariant`** ajoutée, pour modifier une variante inactive depuis le panneau Rewrite.
- **`applyOps` ignore une opération qui vise un élément absent** au lieu de faire échouer le lot (cohérent avec le last-write-wins et le rejeu de la file hors ligne).
- **`structuredClone` et `crypto` déclarés à la main** dans `packages/shared` (`runtime.d.ts`) : le code partagé n'accède ainsi ni aux API Node ni aux API DOM.

## Choix par défaut (étape 2 : API essays)

- **Réseau ciblé, écriture complète** : le client n'envoie que les paragraphes modifiés, mais le serveur relit l'essai, applique `applyOps` et réécrit le document entier dans une transaction. Un essai pèse quelques centaines de Ko au plus, et cette approche garantit des invariants vérifiés (IDs uniques, schéma Zod) à chaque écriture. Un lot incohérent est refusé en 422 et rien n'est écrit, notes comprises.
- **Réponse de `/ops` minimale** (`updatedAt`, `wordCount`) : le client garde son propre état.
- **Opérations idempotentes pour le rejeu hors ligne** : `POST /essays` avec un ID existant renvoie l'essai existant (200 au lieu de 201) ; `DELETE` renvoie 204 même si l'essai n'existe plus ; les notes « save for later » sont des upserts par ID.
- **`wordCount` dénormalisé** dans le document à chaque écriture, pour lister les essais sans charger leur contenu.
- **Dates en `Date` en base** (tri, index) et en ISO 8601 dans les DTO. Les dates des variantes restent des chaînes ISO, embarquées.
- **Module `notes` sans contrôleur pour l'instant** : son service sert déjà à `essays` (save for later, suppression, duplication). Le contrôleur REST arrive avec la feature Notes.
- **La copie d'un essai copie aussi ses notes** avec de nouveaux IDs et des cibles remappées ; le titre devient « Titre (copie) ».
- **Tests d'intégration sur `mongodb-memory-server` en replica set** : `pnpm test` ne dépend pas de Docker. Le binaire `mongod` est téléchargé une fois, au premier lancement des tests.

## Choix par défaut (étape 3 : liste des essais)

- **Front en mode SPA** (`ssr = false`) : les appels `/api` passent par le proxy Vite, et l'état local (IndexedDB, à venir) n'existe que dans le navigateur. Le rendu serveur n'apporterait rien à un outil local.
- **Client API typé** qui valide chaque réponse avec les schémas partagés ; une erreur réseau devient une `ApiError` de statut 0, pour la distinguer d'un refus de l'API.
- **Renommage et suppression optimistes** dans la liste, avec retour arrière et message si l'API échoue. La création et la duplication attendent la réponse (il faut l'ID et le contenu du serveur).
- **Logique de la liste dans une classe à runes** (`essay-list.svelte.ts`), testée sans DOM ; les composants restent minces.
- **Renommage en place** (Entrée valide, Échap annule, perte du focus valide) ; suppression derrière un `<dialog>` de confirmation.
- **Police auto-hébergée** via Fontsource (Inter) : rien n'est chargé depuis Internet. Icônes Lucide.
- **Page d'essai provisoire en lecture seule**, remplacée par l'éditeur à l'étape suivante.

## Choix par défaut (étape 4 : éditeur)

- **TipTap sans StarterKit** : schéma maison `doc > section+ > (sectionTitle, paragraph+)`. Les titres de section n'acceptent aucune mise en forme. Les sections sont `isolating` : aucune suppression ou jointure native ne les traverse.
- **Plugins en ProseMirror pur**, enveloppés dans une extension TipTap : ils se testent sur un `EditorState` sans navigateur.
- **Qui garde l'ID quand il apparaît deux fois** : un paragraphe non modifié garde ses IDs de phrase ; les paragraphes modifiés sont traités dans l'ordre du document et se réservent leurs IDs au fur et à mesure. Pour les blocs, la première occurrence garde l'ID (Entrée au milieu d'un paragraphe : la fin reçoit un nouvel ID).
- **Collage** : les IDs déjà présents dans le document sont régénérés (c'est une copie), sauf pour un glisser-déposer interne, où la source disparaît dans la même transaction.
- **Cimetière de phrases** : les phrases d'un paragraphe supprimé y sont gardées (200 au plus, en mémoire, pour la session) ; un texte collé assez proche reprend leur ID.
- **Pas de segmentation pendant une composition** (IME, touches mortes) : elle est reportée.
- **Raccourcis de structure** : Entrée dans un titre envoie la fin du titre dans un nouveau paragraphe ; Ctrl/Cmd+Entrée crée une section après le paragraphe courant (les paragraphes suivants y passent) ; Retour arrière en tête du premier paragraphe remonte dans le titre, et sur un titre vide fusionne la section avec la précédente.
- **Bouton « Phrases »** dans l'en-tête : affiche les phrases détectées en couleurs alternées (décorations), pour vérifier la segmentation.

## Choix par défaut (étape 5 : sauvegarde automatique)

- **Brouillon par essai plutôt que file d'opérations** : IndexedDB garde, pour chaque essai, le dernier état confirmé par le serveur (`base`) et l'état local (`pending`). À chaque envoi, le client calcule `diff(base, pending)` et l'envoie ; en cas de succès, `base = pending`. Les modifications successives sont ainsi fusionnées d'office, et un envoi interrompu est simplement refait (les opérations sont idempotentes). Les opérations qui ne se déduisent pas du texte (variantes) passent par une file ordonnée, voir l'étape 9.
- **Délai de 1 s après la dernière frappe**, puis écriture du brouillon local avant l'appel à l'API. Enregistrement immédiat quand on quitte la page ou que l'onglet passe en arrière-plan.
- **Échecs** : API injoignable ou erreur 5xx → statut « hors ligne » ou « erreur », nouvel essai avec un délai croissant (1 s, 2 s… 30 s au plus) et dès l'événement `online`. Erreur 4xx → statut « erreur », sans nouvel essai automatique (la prochaine modification relance un envoi).
- **Au chargement d'un essai**, un brouillon qui contient des modifications non envoyées l'emporte sur la version du serveur (last write wins). Si l'API est injoignable, le brouillon permet d'ouvrir l'essai et de continuer à écrire.
- **Rejeu global** des brouillons en attente des essais fermés, au démarrage de l'application et au retour en ligne. Un essai ouvert gère sa propre sauvegarde.
- **Un composant par essai** (`EssayWorkspace`, recréé quand l'ID change) : éditeur et sauvegarde ne survivent pas au passage d'un essai à l'autre.
- **Tests e2e autonomes** : Playwright démarre sa propre API sur un MongoDB en mémoire (port 3100) et sert le front avec `vite preview` sur un build de production (port 5174), avec le Chrome installé sur la machine. `pnpm test:e2e` est séparé de `pnpm test` (plus lent). Le build de production plutôt qu'un second serveur de dev, car Vite refuse deux serveurs de dev sur le même projet : les e2e peuvent ainsi tourner pendant `pnpm dev`. Les adresses sont en `127.0.0.1` : sur cette machine, le client HTTP de Playwright mettait 10 s à se connecter à `localhost`.

## Choix par défaut (étape 6 : Outline)

- **Coquille de l'interface** : rail des modes à gauche (Plan actif ; Produce, Rewrite et Reorder grisés en attendant), panneau gauche de 18 rem, zone d'écriture. Recliquer sur le mode actif ferme son panneau.
- **Le plan est dérivé du document ProseMirror** à chaque modification, jamais stocké à part : il ne peut pas diverger du texte.
- **Les déplacements sont des transactions ProseMirror** qui déplacent les nœuds existants : IDs et marks de phrase suivent, le paragraphe n'est pas re-segmenté, l'undo fonctionne, et la sauvegarde automatique envoie un simple `setStructure`.
- **Une section vidée de son dernier paragraphe** reçoit un paragraphe vide (le schéma en exige un).
- **Glisser-déposer natif HTML5**, sans bibliothèque : moitié haute ou basse d'une carte pour déposer avant ou après ; un paragraphe déposé sur l'en-tête d'une section va en tête de cette section.
- **Clavier** : Alt+↑/↓ sur une carte la déplace d'un cran (un paragraphe passe à la section voisine aux extrémités) ; Entrée ou clic sur une carte place le curseur au début du bloc dans l'éditeur ; Alt+Maj+E replie ou déplie tout.
- **Résumé d'un paragraphe** : sa première phrase, sur trois lignes au plus.
- **Compteur de mots** : les paragraphes seulement, comme côté API (les titres de section ne comptent pas).
- **Entrée en fin de titre** va dans le premier paragraphe s'il est vide, au lieu d'en créer un autre.

## Choix par défaut (étape 7 : Notes)

- **API** : `GET /notes?essayId=…[&kind=…][&targetId=…]`, `PUT /notes/:id` (création ou mise à jour idempotente, ID généré par le client, date de création conservée), `DELETE /notes/:id` (idempotent). Une note ne peut pas changer d'essai.
- **Statut orphelin calculé des deux côtés** : par l'API à partir de l'essai enregistré, et par le client à partir du document en cours d'édition, pour qu'il change immédiatement (suppression de la phrase, puis rattachement après un undo).
- **Extrait de la cible tenu à jour** (2 s après une modification du texte) : une note qui devient orpheline montre le dernier état du texte qu'elle commentait.
- **File locale des notes** (IndexedDB, base `plume-notes`, distincte de celle des brouillons car idb-keyval ne gère qu'un magasin par base) : chaque modification y est écrite puis envoyée ; la dernière modification d'une note remplace la précédente ; rejeu au démarrage et au retour en ligne, avec un délai croissant entre les essais.
- **La liste des notes est en `$state.raw`** : des objets simples, sans proxys réactifs. Les proxys ne passent pas le clonage d'IndexedDB dans le navigateur (Node, lui, les accepte, ce qui masquait le problème en test unitaire) ; un test e2e couvre le cas.
- **Rendu markdown maison et sûr** (échappement avant toute transformation, liens http(s)/mailto seulement) plutôt qu'une bibliothèque plus l'assainissement du HTML : les notes n'ont besoin que d'un markdown simple.
- **Panneau à droite** avec son rail : vue « Contexte » (notes de la phrase, du paragraphe et de la section sous le curseur, plus celles de l'essai) ou « Toutes », puis les orphelines. La note en cours d'édition reste visible même hors contexte.
- **Création** : boutons Phrase / Paragraphe / Section / Essai selon la position du curseur, Alt+Maj+N (élément le plus précis sous le curseur), ou bouton sur une carte de l'Outline, qui affiche aussi le nombre de notes.
- **Survol d'une note** : sa cible est mise en évidence dans l'éditeur (phrase en surbrillance ambrée, bloc en vert).
- **Lint** : règle `svelte/prefer-svelte-reactivity` désactivée (faux positifs sur les collections locales non réactives) ; préfixe `_` accepté pour les variables volontairement ignorées.

## Choix par défaut (étape 8 : Produce)

- **Entrée** : icône du rail ou Ctrl+Alt+P (sur le modèle des raccourcis Ctrl+Alt+lettre de la référence). **Sortie** : Échap ou Ctrl+Alt+P.
- **Vrai plein écran** (API Fullscreen) quand le navigateur l'accorde ; sinon le mode fonctionne dans la fenêtre. En plein écran, Échap est intercepté par le navigateur : la sortie du plein écran fait aussi quitter le mode.
- **Même éditeur dans les deux modes** : seules les classes changent, l'arbre reste le même, donc l'éditeur n'est pas recréé (curseur, historique d'annulation et sauvegarde continuent).
- **Rien d'autre que le texte** : ni en-tête, ni rails, ni panneaux ; correcteur orthographique coupé (pas de soulignement), affichage des phrases et mises en évidence désactivés. Texte en 17 px, colonne de 40 rem, marge haute de 18 % de l'écran.
- **Compteur de mots discret** en bas à droite. La sauvegarde continue en arrière-plan ; seul un problème (hors ligne, erreur) s'affiche à côté du compteur.
- **Indication de sortie** affichée 2,5 s à l'entrée.

## Choix par défaut (étape 9 : Rewrite)

- **File d'opérations ordonnée dans la sauvegarde** (`recordOps`) : au moment d'un choix de variante, le contenu courant est d'abord figé dans la file (sa différence avec l'état précédent), puis l'opération est ajoutée, et le nouveau texte suivra. Le serveur rejoue donc exactement : texte d'avant, choix, texte d'après. Sans cela, le nouveau texte écraserait l'ancienne variante active. Le brouillon garde `queuedOps` et `queuedBase` (état après la file) ; les modifications successives d'une même variante sont fusionnées.
- **La variante active n'est pas dupliquée côté client** : son texte est celui de l'éditeur. Le client ne garde que les variantes inactives et l'ID de l'active (`$state.raw`, sérialisable tel quel dans le brouillon pour l'ouverture hors ligne).
- **Choisir une variante remplace le texte de la phrase hors historique d'annulation** : Ctrl+Z remettrait l'ancien texte sans changer la variante active, et la sauvegarde écrirait alors ce texte dans la nouvelle variante. On revient en arrière en rechoisissant l'autre variante.
- **Espaces de fin** : une variante saisie sans espace final reprend celui de la phrase actuelle à l'activation (et dans l'aperçu), pour ne pas se coller à la phrase suivante.
- **Nouvelle variante vide** (bouton +), saisie dans le panneau en texte brut ; une variante vide ne peut pas être choisie. La variante active se modifie dans le texte lui-même. Pas de suppression de variante : l'historique est conservé.
- **Aperçu dans le contexte** : survoler une variante la montre à la place de la phrase, dans le paragraphe (décorations : la phrase est masquée, la variante affichée), sans toucher au document. La saisie en attente est transmise au survol, pour que l'aperçu montre ce qui vient d'être tapé.
- **Mise en retrait** : en mode Réécriture, tout le texte passe en couleur estompée sauf la phrase travaillée (celle du curseur).
- **Choisir une phrase dans le panneau la sélectionne entièrement** dans l'éditeur : un simple curseur à son début, à la frontière avec la précédente, désignerait la précédente (règle de la frappe). Le contexte d'une sélection se lit à partir de son début.
- **Raccourci** : Ctrl+Alt+W ouvre ou ferme le panneau (comme dans la référence).

## Choix par défaut (étape 10 : Reorder)

- **Panneau Réorganisation** (Ctrl+Alt+R, comme dans la référence) : sections, paragraphes numérotés et phrases en cartes ; glisser-déposer à chaque niveau et Alt+↑/↓ sur une carte qui a le focus. Survol : l'élément est mis en évidence dans le texte ; clic : il y est sélectionné.
- **Déplacer une phrase** reconstruit les paragraphes touchés à partir des nœuds de texte existants : ID (mark) et mise en forme suivent, l'annulation fonctionne, et la sauvegarde envoie un `setParagraph` par paragraphe (côté serveur, la phrase garde ses variantes, voir `applyOps`).
- **Espaces entre phrases rétablis** après un déplacement : chaque phrase sauf la dernière se termine par une espace, la dernière n'en garde pas. Une phrase sans ponctuation finale déplacée au milieu d'un paragraphe peut être fusionnée par la segmentation avec la suivante (une seule garde alors son ID).
- **Clavier** : une phrase en tête de paragraphe remonte à la fin du paragraphe précédent, en fin de paragraphe elle descend au début du suivant (y compris d'une section à l'autre). Paragraphes et sections suivent les règles de l'Outline.
- **Dépôts** : une phrase déposée sur un paragraphe (hors carte de phrase) va à sa fin, ce qui permet de remplir un paragraphe vide ; un paragraphe déposé sur l'en-tête d'une section va en tête de cette section.
- **Pas de sélection multiple** pour l'instant (la référence en a une) ; pas de poignée de déplacement dans la marge de l'éditeur : le glisser-déposer natif du texte dans ProseMirror fonctionne déjà et garde les IDs.
- **Couleur violette** pour les indicateurs de dépôt et l'élément glissé, comme dans la référence.

## Choix par défaut (étape 11 : Save for later)

- **Une note de l'essai** (cible `essay`, origine `savedForLater` avec le type et l'ID de l'élément retiré), dont le corps est le texte retiré, converti en markdown simple (gras, italique ; le souligné n'a pas d'équivalent).
- **Même transaction que le retrait** : la note passe par la file ordonnée de la sauvegarde (`saveForLater`), après l'état du texte d'avant ; le retrait suit. Côté serveur, la note est créée dans la transaction qui retire le texte : l'un ne va pas sans l'autre. Elle est ajoutée tout de suite au panneau Notes, sans passer par la file des notes.
- **Le retrait reste annulable** (Ctrl+Z remet le texte) ; la note, elle, est gardée : rien n'est perdu, au pire le texte existe en double.
- **Une phrase retirée** laisse son paragraphe (même vide) et les espaces entre phrases sont rétablis ; **un paragraphe retiré** seul dans sa section est remplacé par un paragraphe vide.
- **Déclencheurs** : Ctrl+Alt+L (phrase sous le curseur), Ctrl+Alt+Maj+L (son paragraphe) ; boutons sur les cartes de paragraphe de l'Outline, dans les variantes de la phrase (Réécriture), et sur les cartes de phrase et de paragraphe (Réorganisation).
- **Message de confirmation** de 4 s avec un lien « Afficher » qui ouvre les notes (sans lien en mode Produce, qui n'a pas de panneau).
- **Pas de « remettre dans le texte »** depuis une note pour l'instant : on copie-colle son contenu.

## Choix par défaut (étape 12 : Export)

- **Variantes actives seulement**, comme demandé : le serveur part de l'essai enregistré (`exportableFromEssay`), le client du texte de l'éditeur (qui contient la variante active).
- **Markdown produit dans le navigateur** à partir du texte affiché : toujours à jour, sans attendre la sauvegarde, et possible hors ligne. La même fonction partagée (`essayToMarkdown`) sert à l'API (`GET /essays/:id/export?format=md`).
- **Word produit par l'API** (bibliothèque `docx`, qui n'est pas embarquée dans le front) après un enregistrement immédiat ; si l'enregistrement échoue (API injoignable), l'export est annulé avec un message plutôt que de produire un document périmé.
- **Mise en forme** : titre de l'essai (style Titre), titres de section (Titre 1), paragraphes avec gras, italique et souligné. Les sections sans titre n'ont pas de titre ; les paragraphes vides sont ignorés.
- **Markdown** : `#` pour le titre, `##` pour les sections ; gras et italique ; le souligné n'a pas d'équivalent et reste du texte simple. Le markdown présent dans le texte (`*`, `_`, `#` en début de paragraphe…) est échappé pour être reproduit tel quel. La même conversion sert aux notes « save for later ».
- **Nom de fichier** tiré du titre (sans accents ni ponctuation), « essai » par défaut.

## Interface

- **Palette gris anthracite** plutôt que quasi noire (fond `#17181c`, surfaces `#202126` / `#2a2b31`, texte secondaire `#a3a4ab`) : plus de contraste entre les plans et un texte secondaire plus lisible.
- **Liste des essais en cartes** : fond surélevé, bordure, icône, titre en 15 px, infos en gris clair ; actions visibles en permanence (atténuées), entières au survol.
- **Thème clair** : mêmes jetons `@theme`, valeurs redéfinies sous `:root[data-theme='light']` et sous `prefers-color-scheme: light` quand aucun choix n'est fait. Bouton dans l'en-tête (système → clair → sombre), choix dans `localStorage` (`plume-theme`), appliqué par un script dans `app.html` avant le premier rendu. L'ambre des notes et indices passe par un jeton `warn`, plus foncé en clair.

- **En-tête** : logo agrandi, « Plume », un séparateur, puis le fil d'Ariane ; marque et fil d'Ariane dans la police des titres, comme les titres de page et de panneau.
- **Mise en retrait (Réécriture)** : le reste du texte passe en gris moyen (`ink-muted`) plutôt qu'en gris foncé, pour rester lisible et garder le contexte sous les yeux.

- **Tout en sans-serif** (Inter) : texte, titres (en semi-gras, via le jeton `font-title`) et même le code des notes, qui se distingue par son fond. Logo maison, aucun élément de marque d'essay.app.

## Choix par défaut (guide d'écriture)

- **Page dédiée `/guide`**, ouverte par un lien de l'en-tête (présent sur toutes les pages), plutôt qu'un panneau dans l'espace d'écriture : la zone d'édition reste réservée au texte.
- **Contenu repris de `docs/methode.md`**, en données typées (`lib/guide/content.ts`) plutôt qu'en analysant le markdown : les deux se modifient ensemble, la méthode fait référence.
- **Pas d'exercices** : la méthode s'applique à ses propres textes (principes, étapes, règles, question de sortie). Chaque étape indique le mode de Plume où elle se fait.
- **Une seule page avec sommaire** (ancres, sommaire fixe sur grand écran) : la méthode se lit d'un bout à l'autre et se consulte par étape.

## Choix par défaut (carnet d'erreurs)

Validés : page dédiée, ajout depuis la page et depuis l'éditeur, carnet de départ importé, erreurs « acquises » conservées.

- **Collection `mistakes`**, propre à l'auteur (pas à un essai) : `essayId` indique seulement d'où vient l'exemple, et l'entrée reste si l'essai est supprimé.
- **Catégories dans `@plume/shared`** (`MISTAKE_CATEGORIES`), validées par Zod côté API : la même liste servira au guide et à l'aide de l'IA. Ajout de `infinitif-participe`, l'erreur la plus fréquente du carnet de départ.
- **Carnet de départ en données partagées** (`STARTER_MISTAKES`, IDs fixes `er_starter…`) et importé par `POST /mistakes/starter` en `$setOnInsert` : un second import rétablit une entrée supprimée sans écraser celles qui ont été modifiées. Le bouton d'import n'apparaît que sur un carnet vide.
- **Pas de file hors ligne** : comme la liste des essais, les modifications sont optimistes et reviennent en arrière avec un message si l'API refuse. Le carnet se consulte, il ne s'écrit pas au fil de la frappe.
- **Ajout depuis l'éditeur par Ctrl+Alt+E**, dans une fenêtre modale (pas de panneau dans la zone d'écriture) : la sélection, ou à défaut la phrase sous le curseur, devient l'exemple. Désactivé en Produce : on ne corrige pas pendant le premier jet.
- **Messages éphémères (toasts) avec leur propre action** : « Afficher » mène aux notes après un save for later, au carnet après un ajout, et n'apparaît plus après une erreur d'export.
- **Ordre du carnet** : ordre d'ajout (le carnet de départ suit l'ordre de priorité). « Acquises » sous la liste, atténuées, avec « Remettre à surveiller ».

## Choix par défaut (étapes des essais et mise en page)

- **Étape d'un essai** (`stage`) : les étapes de la méthode (`docs/methode.md`), puis « Terminé ». Champ du document `essays`, modifié par `PATCH /essays/:id` (titre et/ou étape). Pas de migration : un essai sans étape est lu au cadrage. Une copie garde l'étape de l'original.
- **L'étape se choisit à la main** : elle dit où en est l'auteur, pas le mode ouvert dans l'éditeur. « Étape suivante » pose d'abord la question de sortie de l'étape en cours (« Pas encore » / « Oui, j'avance ») ; la liste déroulante permet de revenir en arrière ou de sauter une étape.
- **Hors ligne, l'étape n'est pas affichée dans l'essai** : elle n'est pas dans le brouillon local, et une valeur inventée serait fausse. Changement optimiste, annulé avec un message si l'API refuse.
- **Mise en page inspirée des outils d'écriture en ligne** : barre latérale (Nouvel essai, Essais, Carnet d'erreurs, Guide) sur les pages hors édition (`AppShell`), contenu pleine largeur. L'éditeur garde son en-tête, avec les liens Carnet et Guide.
- **Liste des essais en tableau** : Nom, Étape, Mots, Modifié ; tri par colonne (étapes dans l'ordre de la méthode, titres sans tenir compte des accents) ; par défaut, les plus récents d'abord. Toute la ligne ouvre l'essai (lien étiré) ; l'étape et les actions passent au-dessus. Pastille d'étape : un anneau qui se remplit au fil des étapes, sur un vrai `<select>` transparent (clavier et lecteurs d'écran).

## Choix par défaut (relecture par Claude Code)

Validés : bouton dans Plume qui lance Claude Code (abonnement, pas l'API au token) ; relecture de la section sous le curseur ; passages soulignés et panneau Indices.

- **`claude -p` lancé par l'API**, pas d'appel à l'API Anthropic ni d'Agent SDK (tous deux facturés au token avec une clé). `ANTHROPIC_API_KEY` et `ANTHROPIC_AUTH_TOKEN` retirées de son environnement ; dossier de travail neutre (`tmpdir`), sans session enregistrée ; modèle `sonnet` par défaut pour ménager le quota (`PLUME_REVIEW_MODEL`).
- **Serveur MCP dédié (SDK MCP officiel)**, d'abord un paquet stdio (`apps/mcp`), aujourd'hui intégré à l'API en HTTP (`/api/mcp`, voir « Accès Claude ») ; pour le bouton « Relire », le jeton de la relecture le limite à l'essai et à la section relus : le modèle ne choisit pas ce qu'il lit. `--strict-mcp-config`, `--tools ""` et `--allowedTools mcp__plume` : aucun autre outil.
- **Garde-fou dans Plume, pas dans la consigne** : `checkHint` (partagé) refuse un passage non recopié tel quel, une citation absente de la phrase et proche du passage (forme corrigée), un mot absent de la phrase et presque identique à un mot du passage (mot corrigé), une question ou une explication trop proche de la phrase (réécriture). Refus en 422, motif renvoyé au modèle par l'outil, qui corrige ou abandonne.
- **Pas de doublon d'une relecture à l'autre** : `get_section` donne au modèle, phrase par phrase, les indices déjà présents (catégorie, passage, statut) et la consigne lui interdit de reproposer une erreur ouverte ou ignorée ; une erreur « corrigée » encore présente peut revenir. Filet de sécurité côté API : un indice ouvert identique (phrase, catégorie, passage) n'est pas recréé.
- **Indices validés sur le texte enregistré** : le texte est enregistré avant la relecture (annulée si l'enregistrement échoue). Un même indice encore ouvert n'est pas dupliqué si on relance.
- **Trois niveaux d'aide révélés par l'auteur** : 1 la phrase est soulignée en pointillé avec une question ; 2 le passage exact est souligné ; 3 la règle. Le niveau est enregistré. « C'est corrigé » et « Ignorer » ferment l'indice ; « Au carnet » ouvre l'ajout au carnet d'erreurs, pré-rempli (catégorie, passage, règle).
- **Relectures suivies en mémoire** (`rv_…`), une à la fois par essai, 3 minutes au plus : c'est un suivi de tâche, les indices sont la seule donnée enregistrée. Le front interroge l'état toutes les 1,5 s.
- **Consigne selon l'étape** : au cadrage, au plan et au premier jet, surtout la structure et la clarté ; ensuite toutes les catégories, en commençant par le carnet. 8 indices au plus par relecture. Le registre familier d'un message entre collègues n'est pas signalé.
- **Panneaux Notes et Indices exclusifs** à droite ; aucun soulignement en Produce.
- **Faux `claude` pour les tests** (intégration et e2e) : il lance le vrai serveur MCP et parle JSON-RPC sur stdio, donc toute la chaîne est testée sans consommer de quota.

## Choix par défaut (export PDF)

- **PDF produit par l'API** (pdfkit), comme le Word : téléchargement direct, après un enregistrement immédiat ; mêmes règles (variantes actives, paragraphes vides ignorés, nom de fichier tiré du titre).
- **Police Inter embarquée** (`@fontsource/inter`, sous-ensemble latin, normal, gras, italique) : les polices standard du PDF ne couvrent pas toute la typographie française (espace fine insécable, `œ`…). Un caractère hors de ce sous-ensemble (emoji, flèches) ne s'affiche pas.
- **Mise en page** : A4, marges de 2,5 cm, titre en 22 pt, titres de section en 15 pt, texte en 11,5 pt, numéro de page « n / total » en bas.
- **Plutôt que l'impression du navigateur** : un vrai téléchargement, sans boîte de dialogue ni en-têtes ajoutés par le navigateur, et le même chemin que l'export Word.

## Authentification

- **Changement de périmètre** : le brief excluait l'auth ; elle est ajoutée à la demande, avec connexion OAuth GitHub et Google, inscription libre, un compte par couple (fournisseur, identifiant chez le fournisseur), sans fusion par email.
- **`ownerId` = identifiant d'utilisateur** (`us_…`, même format que les autres IDs). « me » reste accepté par les schémas le temps de la migration : les documents de « me » reviennent au premier compte créé.
- **OAuth écrit à la main** (`fetch`, sans Passport) : deux fournisseurs seulement, flux code + `state` + PKCE (S256). Le `state` est stocké en base (usage unique, 10 min) et posé dans un cookie pour lier la connexion au navigateur.
- **Session en base, cookie `httpOnly` `SameSite=Lax`** (`plume_session`, 30 jours, `Secure` si l'URL publique est en https). Seule l'empreinte SHA-256 du jeton est stockée ; un index TTL purge les sessions expirées.
- **Le profil suit le fournisseur** : nom, email et avatar mis à jour à chaque connexion. GitHub : si l'email du profil est privé, adresse principale vérifiée. Google : email ignoré s'il n'est pas vérifié.
- **Connexion de test** (`POST /api/auth/test-login`) : n'existe que si `PLUME_TEST_LOGIN=1`, pour les tests automatisés (un vrai fournisseur ne se pilote pas).
- **Garde global** : toutes les routes exigent une session, sauf `@Public()` (santé, connexion). Chaque service reçoit l'utilisateur et filtre sur `ownerId` : l'essai d'un autre compte répond 404 (on ne révèle pas qu'il existe) ; ses notes et indices suivent l'essai.
- **IDs choisis par le client** (essais, notes, carnet) : un ID déjà pris par un autre compte est refusé (409) au lieu d'écraser ou de renvoyer son document. Le propriétaire vient toujours de la session, jamais du corps de la requête (notes « save for later » comprises).
- **Carnet de départ par compte** : les IDs des entrées de départ sont dérivés (SHA-256) de l'ID de départ et du compte, pour garder l'import idempotent sans collision entre comptes.
- **Jeton de relecture au lieu d'un jeton personnel** : l'API lance elle-même la relecture, donc elle passe à Claude Code un jeton limité à l'essai et à la section relus (d'abord en variable d'environnement du serveur stdio, aujourd'hui en en-tête vers `/api/mcp`), révoqué à la fin de la relecture. Gardé en mémoire : il ne sert qu'aux processus lancés par cette instance. Rien à configurer.
- **Migration au premier compte** : à la création du tout premier compte, ses essais, notes, indices et carnet passent de « me » à ce compte, en une transaction. Un marqueur unique (`migrations`, `legacy-owner`) garantit qu'un seul compte les reçoit, même avec deux premières connexions simultanées. Les entrées du carnet de départ prennent l'ID propre au compte. Un nouveau compte est reconnu à sa date de création (celle posée par `$setOnInsert`).
- **Front : session vérifiée au chargement** (`GET /api/auth/me` dans le `load` de la mise en page) ; sans session, redirection vers `/login?returnTo=…`. Une réponse 401 en cours d'usage renvoie aussi à la connexion. Hors ligne, le dernier utilisateur connu sur ce navigateur (gardé dans `localStorage`) permet de continuer à écrire.
- **Une session expirée ne fait rien perdre** : un 401 est traité comme « à réessayer » (comme une coupure réseau), jamais comme un refus définitif ; brouillons et notes en attente repartent après reconnexion.
- **Bases locales par compte** : `plume-<userId>` (brouillons) et `plume-notes-<userId>` (notes en attente). Deux comptes sur un même navigateur ne se voient pas ; à la déconnexion, les données non envoyées restent dans la base du compte. Les anciennes bases (`plume`, `plume-notes`) sont reprises par le premier compte connecté sur ce navigateur.
- **Page de connexion** : un bouton par fournisseur configuré (lien vers l'API, navigation complète), messages pour une connexion annulée, expirée ou échouée, et formulaire de connexion de test seulement si l'API l'active.

## Accès Claude (jetons personnels)

- **Serveur MCP en HTTP dans l'API plutôt que local** : chaque utilisateur branche son propre Claude Code sur `/api/mcp` avec un jeton personnel (`claude mcp add --transport http … --header "Authorization: Bearer …"`), sans rien installer ni distribuer. Les connecteurs claude.ai / Claude Desktop (OAuth) restent pour plus tard.
- **Jetons personnels** : `plume_…` (le préfixe les distingue des jetons de relecture internes), nommés par l'utilisateur, montrés une seule fois ; seuls l'empreinte et les 12 premiers caractères (pour les reconnaître) sont gardés. Pas d'expiration : révocables, avec la date de dernière utilisation.
- **Droits d'un jeton personnel** : les mêmes routes que le jeton de relecture (`@ReviewAccess` : lire un essai, ses indices, le carnet ; ajouter un indice), sur tous les essais de son propriétaire. Aucune route de modification, de suppression, de gestion des jetons ou de session. La gestion des jetons (`/api/tokens`) exige une session. Dernière utilisation enregistrée au plus une fois par minute.
- **Un seul serveur MCP, en HTTP dans l'API** (`/api/mcp`, transport « streamable HTTP » sans état, réponses JSON) : les outils appellent directement les services (plus d'aller-retour HTTP vers l'API). Le bouton « Relire » l'utilise aussi, avec le jeton de la relecture (essai et section par défaut, rien d'autre). Le paquet stdio `apps/mcp` est supprimé.
- **Outils** : `list_essays` et `get_outline` (nouveaux, pour choisir quoi relire), `get_section` et `add_hint` (essai et section en paramètres, par défaut ceux de la relecture), `get_carnet`. Les consignes (« jamais de correction ni de réécriture ») sont envoyées au client dans les `instructions` du serveur ; `checkHint` reste le garde-fou.
- **Page « Accès Claude »** (menu du compte) : créer un jeton nommé, le voir une seule fois avec la commande `claude mcp add` déjà remplie (adresse = origine du navigateur + `/api/mcp`, donc le proxy en local), lister avec la dernière utilisation, révoquer après confirmation.
- **Indices venus d'ailleurs** : le panneau Indices se recharge quand on revient sur l'onglet, et a un bouton « Actualiser » ; pas de rechargement pendant une relecture (elle recharge à la fin). Pas de temps réel (sondage ou websocket) : inutile pour un usage où l'on passe d'un outil à l'autre.
- **Relecture côté serveur désactivable** (`PLUME_SERVER_REVIEW=0`) : l'API refuse `POST /essays/:id/reviews` (403, avec le renvoi vers « Accès Claude ») et `GET /api/features` le dit au front, qui masque les boutons « Relire » et renvoie vers « Accès Claude ». Les boutons restent masqués tant que l'API n'a pas répondu, pour ne jamais proposer une action refusée. Activée par défaut (usage local).

## Correctifs

- **Frontières de phrases gardées après une ponctuation finale** : à la re-segmentation, une frontière déjà posée entre deux phrases est conservée si la première se termine par `.`, `!`, `?` ou `…` (fermants éventuels) suivis d'une espace, même quand Intl.Segmenter ne couperait pas (minuscule derrière). Sans cela, une variante choisie (ou une phrase déplacée) qui commence par une minuscule fusionnait avec la précédente. Sans ponctuation finale, la règle d'Intl s'applique : supprimer le point fusionne toujours les deux phrases.
- **Plan inspiré d'essay.app** : panneau plus large (26rem), cartes aérées, sections repliées au chargement (une section créée s'ouvre), carte dépliée encadrée. Les paragraphes montrent leur texte (3 lignes) avec sa mise en forme, en couleur de texte normale, au lieu de leur première phrase grisée. Bandeau d'aide refermable (`localStorage`).
- **Une couleur par section** (6 couleurs, `--color-section-0..5`, hors `@theme` car choisies au calcul) : pastille de la carte, cadre de la carte dépliée, et filet vertical dans l'éditeur à gauche des blocs des sections dépliées dans le plan. La couleur dépend de l'ID (elle suit la section déplacée), en évitant celle de la section précédente. Mêmes pastilles en Réécriture et Réorganisation.
- **Lisibilité de tous les panneaux** (Réécriture, Réorganisation, Notes, Indices) : panneaux de 24rem, titres en 18 px, texte du contenu en 14 px et en couleur normale, plus d'espace entre les éléments.
- **Poignées dans l'éditeur** (« + » et « ⠿ » à gauche du bloc survolé) : « + » ajoute un paragraphe vide après le paragraphe (en tête de section depuis un titre) ; « ⠿ » se glisse pour déplacer le paragraphe, ou la section depuis son titre, avec une ligne qui montre l'arrivée et Échap pour annuler. Glisser au pointeur (pas le glisser-déposer natif, qui déplacerait le contenu à sa façon) ; le dépôt passe par les commandes du plan (IDs conservés, annulable). Masquées en Produce. Au clavier, le plan reste le moyen de déplacer (Alt+↑/↓).
- **Réécriture sur le modèle d'essay.app** : liste des phrases à plat (un espace plus grand entre deux paragraphes, intitulés de section avec leur pastille), variantes en boutons radio (rond vert coché pour l'active), barre d'outils de la phrase travaillée : gras, italique, souligné (sur la sélection, ou toute la phrase sans ses espaces de fin), mettre de côté, ajouter une note. Une variante inactive se supprime (corbeille au survol) : nouvelle opération `deleteVariant`, sans effet sur la variante active.
- **Réorganisation** : titre de section dans sa propre carte, plus d'étiquette « Paragraphe N » ; les actions du paragraphe (glisser, aller au paragraphe, mettre de côté) apparaissent au survol dans une colonne réservée à droite, pour ne jamais recouvrir le texte. La mise de côté d'une phrase se fait depuis la Réécriture (ou Ctrl+Alt+L).
- **Barre de droite de l'essai** : en plus de Notes et Indices, « Afficher les phrases », Carnet d'erreurs et Guide (liens vers leurs pages), retirés de l'en-tête. L'en-tête ne garde que l'enregistrement, l'export et « Relire ».
- **Plus de contrôle d'étape dans l'essai** (« Cadrage / Étape suivante » retiré de l'en-tête) : l'étape se change depuis la colonne « Étape » de la liste des essais.
- **Supprimer un paragraphe vide** : bouton corbeille (au survol) dans le Plan et en Réorganisation, et Retour arrière dans un paragraphe vide en tête de section (avant, le curseur remontait seulement dans le titre). Jamais le seul paragraphe d'une section (le schéma en exige un). Annulable.

## Déploiement

- **Images construites par GitHub Actions, pas sur le VPS** (2 Go de RAM, partagé avec easy-inventory) : `plume-api` et `plume-web` sur GHCR, taguées par commit et `latest` ; le VPS ne fait que `pull` et `up -d --wait`. Revenir en arrière = relancer avec un autre `PLUME_TAG`.
- **Front servi par le build adapter-node seul** (autonome, sans `node_modules`) ; API avec `pnpm deploy --prod` (dépendances de production et `@plume/shared` compilé).
- **Derrière le nginx existant de l'hôte** plutôt qu'un Caddy en plus (deux serveurs ne partagent pas 80/443) : conteneurs liés à `127.0.0.1` (3110 front, 3111 API), MongoDB sans port publié, certificat par certbot.
- **Mémoire bornée** : MongoDB 512 Mo (cache WiredTiger 256 Mo), API 384 Mo, front 128 Mo (environ 220 Mo mesurés au repos).
- **Secrets** : `~/plume/.env` rempli à la main sur le serveur (identifiants OAuth), jamais dans le dépôt ni réécrit par le workflow ; GitHub ne garde que l'accès SSH. Le VPS télécharge les images avec le jeton éphémère du job, retiré juste après.
- **Relecture côté serveur coupée** (`PLUME_SERVER_REVIEW=0`) : chacun relit avec son propre Claude.
- **Sauvegarde** : `mongodump` quotidien (timer systemd), 14 jours gardés, écrit dans un fichier temporaire pour ne jamais laisser d'archive tronquée.

## Présentation de bienvenue

- **Une fenêtre en 4 écrans** (Plan, Premier jet, Réécriture, Réorganisation), ouverte automatiquement à la première visite connectée, puis depuis le menu du compte (« Les 4 étapes »). Textes repris du guide, en plus court ; pas d'exercice.
- **« Déjà vue » stockée dans le navigateur** (localStorage), pas sur le compte : le plus simple, quitte à la revoir sur un autre appareil. Les tests e2e partent avec le marqueur posé, sauf le test dédié.
