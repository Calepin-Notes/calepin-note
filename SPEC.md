# Prompt Claude Code : Calepin Notes, application de notes Markdown hors ligne

> Mode d'emploi : crée un dossier vide, place ce fichier dedans sous le nom `SPEC.md`, lance Claude Code et écris :
> « Lis SPEC.md en entier, pose-moi tes questions, puis réalise la phase 1 uniquement. »

---

## 1. Rôle et objectif

Tu es le développeur principal de **Calepin Notes**, une application de prise de notes Markdown inspirée d'une application de référence. Je l'utiliserai d'abord pour moi, puis je la commercialiserai : elle est donc multi-utilisateur dès le départ, chaque compte ayant ses données strictement cloisonnées.

« Calepin Notes » est un nom de travail, pas encore validé juridiquement. Le code est hébergé dans l'organisation GitHub `calepin-notes`, dépôt `calepin-note` (public pour lecture seulement : tous droits réservés, voir `LICENSE`). Le nom, le slogan et les couleurs de marque doivent être définis à un seul endroit (`shared/brand.ts`) et jamais écrits en dur ailleurs, y compris dans le manifeste PWA, les e-mails et le nom du serveur MCP.

Elle doit :

- fonctionner sur ordinateur (Mac, PC) et téléphone (iOS, Android) sous forme d'application web installable (PWA) ;
- fonctionner entièrement hors ligne : lire, créer, modifier, organiser et rechercher sans connexion ;
- se synchroniser avec le serveur dès que la connexion revient, sans jamais perdre de données ;
- exposer les notes de chaque utilisateur à ses agents IA via un serveur MCP ;
- être prête pour une offre payante par abonnement, sans que le paiement soit implémenté en version 1.

La priorité est la qualité des fonctionnalités et la fiabilité de la synchronisation, pas la vitesse de livraison.

## 2. Règles de travail

- Avant d'installer un outil, consulte sa documentation officielle actuelle et utilise la dernière version stable. Ne te fie pas à ta mémoire pour les API d'AdonisJS, du SDK MCP ou de vite-plugin-pwa.
- Travaille phase par phase (section 11). À la fin de chaque phase : tests verts, commit, court résumé, puis attends mon accord.
- TypeScript strict partout. Aucun `any` non justifié.
- Écris les tests de la synchronisation avant son implémentation.
- Si une exigence est ambiguë ou si deux exigences se contredisent, pose la question au lieu de deviner.
- Ne crée aucune fonctionnalité hors de ce document.
- Interface en anglais et en français dès le départ, avec vue-i18n : aucun texte d'interface écrit en dur. L'anglais d'abord : le site et l'application s'ouvrent en anglais quelle que soit la langue du navigateur ou du système ; le français se choisit, et ce choix est gardé sur l'appareil et sur le compte. Une page française du site ouvre l'application en français (`?lang=fr`). Code, noms de variables et commits en anglais.
- Sécurité multi-utilisateur : aucune requête ne lit ou n'écrit une entité synchronisée sans filtre sur l'utilisateur connecté. Ce filtre est centralisé (portée de requête ou service commun), pas répété à la main dans chaque contrôleur.

## 3. Stack imposée

**Serveur**

- AdonisJS 7 (starter kit API), Node.js 24 ou plus récent
- Lucid ORM + PostgreSQL 16 ou plus récent, extension `pg_trgm`
- VineJS pour la validation
- Japa pour les tests
- SDK MCP TypeScript officiel (`@modelcontextprotocol/sdk`, ligne stable), transport Streamable HTTP

**Client**

- Vue 3 (Composition API, `<script setup>`), Vite, Vue Router, Pinia
- Application monopage (SPA). Pas d'Inertia : les pages rendues par le serveur sont incompatibles avec le hors-ligne.
- Tailwind CSS
- Dexie (IndexedDB) comme base locale : c'est la source de vérité de l'interface
- CodeMirror 6 pour l'éditeur
- markdown-it, Shiki, Mermaid, KaTeX pour le rendu
- MiniSearch pour la recherche locale
- vite-plugin-pwa (Workbox) pour le service worker et le manifeste
- Tauri 2 pour l'application de bureau (dernière version stable, à vérifier dans sa documentation)
- Vitest pour les tests unitaires, Playwright pour les tests de bout en bout

**Organisation du dépôt**

```
/server   API AdonisJS, sync, MCP
/web      SPA Vue
/shared   types et schémas partagés (entités, messages de sync)
/desktop  application de bureau Tauri (emballe /web)
/docker   Dockerfile, docker-compose.yml, Caddyfile
```

Monorepo avec workspaces npm ou pnpm. En production, AdonisJS sert le build de `/web`.

## 4. Principe d'architecture : local d'abord

- L'interface lit et écrit uniquement dans Dexie. Elle n'attend jamais le réseau.
- Chaque écriture locale ajoute une entrée dans une file d'attente (`outbox`).
- Un moteur de synchronisation, en arrière-plan, pousse la file vers le serveur et tire les changements distants.
- Le serveur PostgreSQL est la copie de référence entre appareils et la source des agents IA.

## 5. Modèle de données

Tous les identifiants sont des UUID v7 générés côté client.

**Champs communs à toutes les entités synchronisées**

- `id` (uuid)
- `user_id` (propriétaire, indexé, attribué par le serveur à partir de la session ou du jeton, jamais accepté depuis le client)
- `revision` (entier, incrémenté par le serveur à chaque modification acceptée)
- `sync_seq` (bigint, valeur d'une séquence PostgreSQL globale, attribuée à chaque modification acceptée)
- `created_at`, `updated_at`
- `deleted_at` (suppression logique, jamais de suppression physique immédiate)

**Entités**

- `notebooks` : `name`, `parent_id` (nullable, carnets imbriqués), `position`, `icon` (nom d'icône Lucide), `is_default`
- `notes` : `title`, `body` (Markdown), `status` (`none`, `active`, `on_hold`, `completed`, `dropped`), `pinned` (booléen), `notebook_id`, `trashed_at` (corbeille), `agent_unread` (modifiée par un agent et pas encore ouverte)
- `tags` : `name` (unique par utilisateur), `color`
- `note_tags` : `note_id`, `tag_id`
- `note_revisions` (serveur seulement) : `note_id`, `title`, `body`, `author` (`user` ou nom du jeton MCP), `created_at`. Une ligne à chaque modification acceptée, les dernières conservées par note : 50, ou 500 avec l'offre Pro (§9).
- `note_task_checks` (serveur seulement) : `note_id`, `checked_at` (heure de l'appareil), `count`, `created_at` (réception). Tâches cochées par l'utilisateur, pour les statistiques d'activité (§8.4).
- `templates` : `title`, `body`, `catalog_key` (clé de l'entrée de la galerie dont le modèle est une copie, sinon nul)
- `assistant_prompts` (prompts personnalisés de l'assistant IA) : `name`, `instruction`
- `attachments` : `note_id`, `filename`, `mime_type` (images uniquement), `size_bytes`, `sha256`. Le fichier est stocké sur disque côté serveur et dans IndexedDB côté client, envoyé hors de la file de mutations, avec reprise en cas de coupure.
- `shared_notes` : `note_id`, `public_slug`, `created_at`, `revoked_at` (partage par lien public, page en lecture seule sans aucune donnée du compte).
- `agent_activity` (serveur, tirée par les clients) : `token_name`, `action` (`read`, `write`, `trash`), `note_id`, `created_at`. Conserver 30 jours.

**Tables techniques**

- `users` : `email` (unique), `password` (haché), `email_verified_at`, `locale`, `time_zone`, `theme` (thème de couleurs choisi, nul tant qu'aucun ne l'est), `theme_step_seen_at` (étape « Personnalisez » vue ou passée), `onboarding_completed_at` (assistant de premier lancement terminé ou passé), `last_seen_version` (dernière version dont les nouveautés ont été vues, ne recule jamais), `mcp_enabled` (accès MCP, vrai par défaut), `assistant_settings` (réglages non secrets de l'assistant IA, nul tant qu'aucun n'est choisi ; jamais de clé), `plan` (`free` par défaut), `plan_expires_at`, `storage_used_bytes`, `totp_secret` (chiffré), `recovery_codes` (hachés), `deleted_at`
- `access_tokens` (jetons pour le MCP, rattachés à un utilisateur, avec nom et portée `read` ou `read_write`)
- Côté client : `outbox`, `sync_state` (curseur `last_seq`), `conflicts`. La base Dexie est nommée d'après l'identifiant de l'utilisateur, pour que deux comptes sur le même appareil ne se mélangent jamais ; à la déconnexion, proposer d'effacer les données locales.

## 6. Protocole de synchronisation

**Poussée : `POST /api/sync/push`**

- Corps : liste ordonnée de mutations `{ mutation_id, entity, op: upsert | delete, id, base_revision, data }`.
- Le serveur traite chaque mutation dans une transaction :
  - `mutation_id` déjà vu : réponse identique à la première fois (idempotence).
  - `base_revision` égale à la révision actuelle : accepter, incrémenter `revision`, attribuer `sync_seq`.
  - Sinon : conflit.
- Réponse : résultat par mutation (`accepted` avec la nouvelle révision, ou `conflict` avec la version serveur).

**Règles de conflit**

- Notes : ne jamais écraser. La version serveur reste la note principale. La version locale est enregistrée comme nouvelle note intitulée « Titre (conflit du JJ/MM/AAAA) » dans le même carnet, et signalée dans l'interface.
- Si seuls des champs différents ont changé (titre, carnet, statut, tags d'un côté, corps de l'autre), fusionner champ par champ sans créer de copie.
- Si le corps a changé des deux côtés, tenter une fusion à trois voies ligne par ligne à partir de la révision de base. La copie de conflit n'est créée que si les deux côtés ont modifié les mêmes lignes.
- Carnets et tags : la dernière écriture acceptée par le serveur gagne.
- Suppression contre modification : la modification gagne, l'élément est restauré.

**Tirage : `GET /api/sync/pull?since=<last_seq>&limit=500`**

- Renvoie toutes les entités de l'utilisateur connecté dont `sync_seq` est supérieur au curseur, suppressions logiques comprises, triées par `sync_seq`, avec `next_seq` et `has_more`.
- Une mutation poussée sur un identifiant appartenant à un autre utilisateur est rejetée comme si l'entité n'existait pas.
- Le client applique le lot dans une transaction Dexie puis avance son curseur.

**Déclenchement**

- Au démarrage, au retour en ligne, au retour au premier plan, 2 secondes après la dernière frappe, puis toutes les 30 secondes si l'application est ouverte.
- Reprise avec délai exponentiel en cas d'erreur réseau.
- Un seul cycle à la fois (verrou via Web Locks ou équivalent), y compris avec plusieurs onglets.

**Indicateur d'état visible** : synchronisé, en attente (n modifications), hors ligne, erreur.

**Tests obligatoires de la sync**

- Deux clients modifient la même note hors ligne puis se reconnectent : aucune perte, une copie de conflit.
- Rejouer deux fois la même poussée ne duplique rien.
- Coupure réseau au milieu d'une poussée : reprise correcte.
- Suppression sur A, modification sur B : la note est restaurée.
- Premier chargement d'un appareil vide avec 5 000 notes.
- Cloisonnement : l'utilisateur B ne peut ni tirer, ni modifier, ni supprimer, ni deviner l'existence d'une entité de l'utilisateur A, par l'API de sync comme par le MCP.

## 7. Hors ligne et PWA

- Le service worker met en cache toute la coquille de l'application (HTML, JS, CSS, polices, grammaires Shiki, Mermaid, KaTeX) : l'application se lance sans réseau. Seule exception : la mise en page ELK de Mermaid (1,5 Mo), gardée à sa première utilisation en ligne ; les diagrammes ordinaires n'en ont pas besoin.
- Aucune ressource chargée depuis un CDN.
- Appeler `navigator.storage.persist()` au premier lancement et afficher le résultat dans les réglages.
- Session longue durée (cookie de 90 jours renouvelé). Si la session expire hors ligne, l'application reste utilisable et demande la reconnexion au retour du réseau, sans vider la file d'attente.
- Manifeste complet : nom, icônes, `display: standalone`, couleurs clair et sombre. Un manifeste par langue, celle choisie dans l'application (pas celle du navigateur), avec le même `id` : une application déjà installée reste la même.
- Bouton « Exporter tout » (archive ZIP de fichiers .md avec en-tête YAML, et leurs images) accessible hors ligne, comme filet de sécurité.
- Documenter dans le README la limite connue : iOS peut purger le stockage d'une PWA non utilisée pendant plusieurs semaines ; seules des modifications non encore synchronisées seraient alors perdues.

## 8. Fonctionnalités et expérience utilisateur : parité avec l'application de référence

**Principe.** Calepin Notes reproduit le fonctionnement et l'ergonomie de l'application de référence (mise en page, parcours, comportements, logique des raccourcis), avec sa propre identité visuelle (section 8 bis). Référence à consulter avant chaque phase : la page des fonctionnalités et la documentation publiques de l'application de référence. On reproduit des comportements, jamais des éléments protégés : ne copie ni code, ni textes, ni icônes, ni noms de thèmes ou de modèles de l'application de référence. Exceptions décidées : l'interface est dense (tailles, espacements, rayons, épaisseurs de bordure, section 8 bis), et des thèmes de couleurs **optionnels** reprennent des palettes ouvertes, sous leur propre nom et leur propre licence : Graphite (gris neutres et accent bleu de la palette Tailwind CSS, licence MIT), Nord, Solarized, Catppuccin et Gruvbox (licence MIT). Aucun n'est le thème par défaut : l'identité de Calepin Notes reste crème et corail.

Tout ce qui figure dans cette section fait partie de la version initiale : il n'y a pas de seconde version prévue pour y reporter des points. Les phases de la section 11 fixent seulement l'ordre de construction. La mention **[Bureau]** signale ce qui n'existe que dans l'application de bureau (Tauri), le reste fonctionnant aussi dans l'application web.

### 8.1 Mise en page

- Trois colonnes redimensionnables et repliables : barre latérale (toutes les notes, modèles, arbre des carnets, statuts, tags, activité des agents), liste de notes, éditeur.
- Pas de ligne d'en-tête de l'application sur ordinateur et tablette : le logo et le menu de compte (e-mail, langue, réglages, déconnexion) sont en haut de la barre latérale. Barre latérale repliée, le menu de compte et l'état de la synchronisation passent en haut de la première colonne visible ; les pages sans barre latérale (réglages, aide, statistiques) les portent dans leur première ligne.
- En-tête de l'éditeur : précédent et suivant, boutons de mode d'affichage, plan de la note, mode sans distraction, menu d'actions (bouton « ⋯ » ou Ctrl/Cmd+J).
- Mode sans distraction (Ctrl/Cmd+Maj+D) : masque la barre latérale et la liste.
- Téléphone : une colonne à la fois, navigation par pile, barre d'édition au-dessus du clavier (lien, surlignage, commandes slash, outils de tableau).

### 8.2 Éditeur

- Markdown en texte brut avec CodeMirror 6, sans mode WYSIWYG, identique sur ordinateur et téléphone.
- Markdown GitHub : tableaux avec alignement, listes de tâches, barré, notes de bas de page, indices et exposants, commentaires HTML masqués dans l'aperçu.
- Trois modes : éditeur seul, aperçu seul (Ctrl/Cmd+E), côte à côte (Ctrl/Cmd+P).
- Barre flottante à la sélection : gras, italique, code, lien, titres, listes, tâches, alertes, surlignage.
- Commandes slash : « / » sur une ligne vide pour insérer titre, liste, tâche, bloc de code, citation, séparateur, image, alerte, lien vers une note.
- Gras Ctrl/Cmd+B, italique Ctrl/Cmd+I. Coller une URL sur une sélection crée un lien.
- Blocs de code : choix du langage après trois accents graves, autocomplétion du langage, bouton copier.
- Emoji par « : » suivi de deux caractères. Alertes GitHub (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`) colorées et autocomplétées.
- Liens entre notes par « [[ » : recherche avec aperçu ; si la note n'existe pas, elle est créée, liée et ouverte. Liens vers une ligne, une plage de lignes ou un titre.
- Surlignage par balise `<mark>`.
- Listes : Tab et Maj+Tab indentent, la numérotation se met à jour seule, les tâches cochées sont barrées.
- Convertir une liste en liste à cocher, à puces, numérotée ou en texte simple : toute la liste autour du curseur, sous-listes comprises, ou les seules lignes sélectionnées. Depuis la barre flottante, la barre du téléphone ou la palette.
- Barre des tableaux : aligner les colonnes, déplacer, ajouter, supprimer lignes et colonnes.
- Retour à la ligne : toutes les lignes, prose seule, ou tout sauf le tableau ou le bloc de code sous le curseur (valeur par défaut).
- Curseurs multiples, sélection rectangulaire, commandes de lignes (dupliquer, déplacer, joindre, trier, changer la casse, sélectionner toutes les occurrences, commenter).
- Enregistrement automatique dans Dexie à chaque pause de frappe. Correcteur orthographique du navigateur. Options d'affichage : numéros de ligne, largeur de lecture.
- Images collées ou déposées, stockées en pièces jointes synchronisées, redimensionnables (`![w:320 h:240]` et préréglages).
- Collage d'URL avec choix du format et récupération du titre de la page en arrière-plan.

### 8.3 Aperçu

- Coloration de plus de 100 langages (Shiki), numéros de ligne, en-tête avec nom de fichier, bouton copier.
- Diagrammes Mermaid avec zoom, déplacement et plein écran. Formules KaTeX en ligne et en bloc, avec numérotation.
- Pastille de couleur pour une valeur hex, `rgb()` ou `hsl()` entre accents graves.
- Recherche dans l'aperçu, y compris dans les blocs de code. Visionneuse d'images au double-clic.
- Extraits de code GitHub à partir d'un lien vers une plage de lignes.
- Bouton sur chaque liste pour la convertir (à cocher, à puces, numérotée, texte simple), avec annulation.

### 8.4 Organisation

- Carnets imbriqués sans limite de profondeur, compteur de notes, carnet par défaut. Un carnet replié liste aussi les notes de ses sous-carnets.
- Vue « espace de travail » : la barre latérale se restreint à un arbre de carnets, avec ses propres statuts et tags.
- Chemin du carnet affiché dans la liste quand elle mélange plusieurs carnets, cliquable.
- Icône par carnet (jeu Lucide) et ordre par glisser-déposer, tous deux synchronisés.
- Tags illimités par note, suggestions à la frappe.
- Statuts : actif, en attente, terminé, abandonné. Filtres et raccourcis.
- Épinglage en haut de liste. Tri par date de modification, date de création ou titre ; pendant une recherche de texte, le tri par pertinence est proposé en plus, sans changer le tri par défaut (les notes épinglées restent en tête).
- Actions en lot : déplacer, taguer, changer le statut, supprimer. Ctrl/Cmd+D duplique une note.
- Corbeille avec restauration et suppression définitive.
- Historique des révisions : une révision à chaque pause de frappe, vue des différences, restauration, annulation de la restauration.
- Statistiques d'activité : notes créées et tâches sur 52 semaines, séries. Une tâche compte le jour où elle est cochée sur l'appareil, même hors ligne ; restaurer une révision, modifier le texte d'une tâche déjà cochée ou l'écriture d'un agent ne comptent pas.

### 8.5 Recherche et navigation

- Recherche plein texte locale avec qualificateurs `book:`, `tag:`, `status:`, `title:`, `body:`, expressions entre guillemets (cherchées dans le contenu tel qu'il est écrit et tel qu'il se lit, sans gras, italique, texte barré, code en ligne ni liens), exclusion par « - », surlignage des résultats. `book:` prend un nom de carnet (tous les carnets de ce nom) ou un chemin (`book:"Travail/Projets"`), sous-carnets compris.
- Palette de commandes (Ctrl/Cmd+K) : recherche floue de commandes, carnets, tags, ainsi que des titres et tâches de la note courante.
- Plan de la note : saut entre sections, suivi de la position dans l'éditeur ou l'aperçu.
- Retour et avance dans l'historique de navigation (clavier et boutons).
- Recherche floue dans les menus de carnets et de tags.

### 8.6 Modèles de notes

- Sélecteur par Ctrl/Cmd+T, par le menu du bouton « Nouvelle note » ou par un bouton sur une note vide, avec recherche et aperçu. « Nouvelle note » crée tout de suite une note vide, avec ou sans modèles : les modèles sont derrière la flèche placée à côté (sur téléphone, l'icône des modèles en tête de la liste).
- Entrée « Modèles » dans la barre latérale, qui ouvre la gestion des modèles.
- Modèles personnalisés avec une syntaxe de gabarit sans exécution de code, pouvant préremplir titre (avec dates), tags, carnet et statut. Une barre oblique inverse devant une variable (`\{{date}}`) l'écrit telle quelle dans la note, sans la remplacer.
- Un bloc d'instructions destiné aux agents IA est retiré des notes créées à partir du modèle.
- Modèles et carnets de départ fournis, au contenu rédigé par nous.
- Galerie de modèles livrée avec l'application, en lecture seule, classée par thème (travail et réunions, développement logiciel, personnel et journal, études et apprentissage, écriture et contenu, vie pratique, freelance et business), en français et en anglais, avec recherche et aperçu. « Ajouter à mes modèles » copie une entrée dans les modèles de l'utilisateur, synchronisés et modifiables, sans carnet imposé ; les entrées déjà copiées sont marquées « Ajouté ». Les agents ne voient que les modèles de l'utilisateur. Le sélecteur propose aussi la galerie, par thème, après les modèles de l'utilisateur : l'utiliser crée la note sans copier le modèle. La flèche du bouton « Nouvelle note » ouvre un menu pour créer la note depuis un modèle ou depuis la galerie. Un réglage retire la galerie du sélecteur et de ce menu ; elle reste dans la gestion des modèles. Une commande de la palette ouvre la galerie. L'assistant de premier lancement prend les modèles de ses structures dans la galerie, rangés dans les carnets de la structure, et propose d'ajouter aussi ceux des thèmes choisis ; ces modèles sont marqués « Ajouté ».

### 8.7 Agents IA

- Serveur MCP (section 10) : chercher, lire, créer et modifier notes, carnets et tags.
- Les réglages génèrent une commande de connexion prête à coller pour Claude Code et pour Codex, et une configuration JSON pour les autres agents.
- Un interrupteur par compte, activé par défaut, coupe l'accès MCP. Désactivé, tout appel à `/mcp` est refusé avec un message clair ; les jetons sont conservés et refonctionnent dès la réactivation. Le panneau des agents reste visible et indique que l'accès est coupé. Si l'offre du compte exclut le MCP, l'accès reste refusé quel que soit l'interrupteur.
- Si un agent modifie la note ouverte, le curseur et l'historique d'annulation de l'utilisateur sont conservés.
- Activité des agents dans la barre latérale : agents connectés, dernière activité de chaque agent, notes lues, écrites ou mises à la corbeille. Une note clignote dans la liste pendant qu'un agent la lit ou l'écrit.
- Marque « non lu » sur les notes créées ou modifiées par un agent, jusqu'à leur ouverture, synchronisée entre appareils.
- Copie des identifiants de notes, carnets et tags depuis le menu contextuel.
- Assistant IA en ligne : sélection d'un passage, description de la modification, remplacement. Préréglages (corriger, résumer, reformater, convertir en tableau ou liste, diagramme Mermaid) et prompts personnalisés. Clé d'API fournie par l'utilisateur (Anthropic ou compatible OpenAI), interrupteur général. Les réglages proposent la liste des modèles du fournisseur, avec saisie libre en secours, et un bouton pour tester la clé. Une demande en erreur peut être relancée. Un refus du modèle est affiché tel quel, sans bascule vers un autre modèle.
- Suggestions de modification en texte fantôme (Tab accepte, Échap ignore).

### 8.8 Export, import et partage

- Export d'une note, d'un carnet ou de tout, en Markdown ou HTML. Export complet en ZIP accessible hors ligne.
- Import de fichiers et dossiers Markdown ou HTML (les sous-dossiers deviennent des carnets imbriqués). Sur un Mac, la section d'import propose un guide pour exporter l'app Notes d'Apple avec le script fourni, puis importer le dossier obtenu ; l'import reste générique (pas d'importeur dédié, voir 8.10 bis).
- Partage d'une note par lien public.
- Double authentification TOTP avec codes de récupération.

### 8.9 Clavier et personnalisation

- Raccourcis personnalisables par contexte (éditeur, liste de notes, application), y compris les séquences de plusieurs touches. Liste consultable dans l'application.
- Mode Vim en option (extension Vim de CodeMirror), avec numéros de ligne relatifs.
- Assistant de premier lancement : création de carnets de départ, connexion d'un agent IA, courte visite. Relançable depuis l'aide.
- Nouveautés : après une mise à jour, une petite carte sur l'écran des notes annonce la nouvelle version, une seule fois par compte (web et bureau, tous appareils confondus). Elle ouvre une fenêtre avec les nouveautés de chaque version, en textes courts écrits pour les utilisateurs, en français et en anglais ; la même fenêtre se rouvre depuis l'aide. La carte reste jusqu'à ce qu'on la ferme ou qu'on ouvre les nouveautés, jamais par-dessus l'assistant ou la visite. Un nouveau compte part de la version courante : les versions passées ne lui sont pas annoncées.
- Thèmes : thèmes par variables CSS, chacun en clair et en sombre, le mode suivant celui du système ou forcé. Six thèmes de couleurs : Calepin (par défaut), Graphite, Nord, Solarized, Catppuccin et Gruvbox.
  - Le thème de couleurs est gardé sur le compte et suit l'utilisateur sur tous ses appareils ; la copie locale sert au premier affichage et hors ligne. Le mode (système, clair ou sombre) reste propre à chaque appareil.
  - Sélecteur visuel, le même dans Réglages > Apparence et à la première entrée : une carte par thème, miniature d'une note dessinée avec les couleurs du thème, et une carte par mode (« Comme le système » montre les deux moitiés). Un clic applique aussitôt le choix.
  - Étape « Personnalisez » : affichée une seule fois par compte, à la première entrée dans l'application une fois l'adresse e-mail vérifiée, avec « Passer » (Calepin, mode du système) et « Suivant ». Les adresses que l'exploitant dispense de vérification (variable d'environnement `EMAIL_VERIFICATION_EXEMPT`) la voient sans attendre. Elle précède l'assistant de premier lancement et n'en fait pas partie.

### 8.10 Application de bureau [Bureau]

La même SPA est emballée avec Tauri 2 pour macOS, Windows et Linux. Elle ajoute :

- Raccourcis globaux : afficher ou masquer la fenêtre, ouvrir une note rapide, même en arrière-plan.
- Icône dans la barre système : l'application reste active et se rouvre instantanément.
- Nouvelle note dans une fenêtre séparée (Ctrl/Cmd+Maj+N), enregistrée dans le carnet courant.
- Glisser une note vers un terminal ou un éditeur : elle devient un lien Markdown `calepin://note/…` ; un carnet donne son nom et son identifiant. Avec Option/Alt maintenu, la note glissée donne son contenu Markdown (`# Titre` puis le corps), pour lancer une session d'un agent comme Claude Code ou l'application Claude.
- Serveur HTTP local (désactivé par défaut, protégé par jeton, écoute sur 127.0.0.1 uniquement) pour les scripts et automatisations.
- Fichiers `init.js` et `styles.css` dans le dossier de données de l'utilisateur, chargés au démarrage.
- Système de plugins : un plugin est un dossier local avec un manifeste, chargé au démarrage, qui peut ajouter des commandes, des sources à la palette, des extensions CodeMirror, des règles de rendu Markdown et des éléments d'interface. API TypeScript typée et documentée, exemples fournis. Un plugin n'est jamais installé ni exécuté sans action explicite de l'utilisateur.
- Mode présentation : une note devient des diapositives, découpées aux titres.
- Fenêtre étroite (600 à 1000 px) : deux colonnes, la liste et la note ; la barre latérale repliée se montre à la place de la liste.
- Clés d'API de l'assistant IA stockées dans le trousseau du système.
- Installée par le `.deb`, l'application ne peut pas se mettre à jour seule : un avis sur l'écran des notes signale une version plus récente, avec un lien de téléchargement. Fermé, il ne revient que pour la version suivante. Il n'apparaît pas là où la mise à jour est automatique, ni quand la vérification échoue.

### 8.10 ter Application native de téléphone [Mobile]

La même SPA est emballée avec Tauri 2 pour iOS, puis Android. Usage personnel d'abord : installée depuis Xcode ou par un APK, sans App Store, TestFlight ni Play Store. La PWA reste proposée. Elle ajoute :

- Stockage plus fiable : les notes et les modifications en attente ne sont pas purgées après des semaines sans ouverture. Si le stockage de la vue web ne le garantit pas, la file d'attente est aussi gardée dans un fichier de l'application.
- Interface de téléphone (celle de la PWA), encoches et clavier virtuel compris ; ni barre système, ni raccourcis globaux, ni fenêtres multiples, ni serveur HTTP local, ni fichiers personnels et plugins, ni mise à jour automatique.
- Secrets (session, clés de l'assistant IA) dans le trousseau du système, jamais dans un fichier en clair.
- Synchronisation au lancement et au retour au premier plan.
- Partage depuis une autre application : un texte ou un lien devient une note, même hors ligne ; elle apparaît à la prochaine ouverture de l'application.
- Widget d'écran d'accueil : notes récentes et bouton « Nouvelle note ». Un appui ouvre la note par un lien `calepin://`. Rien n'est affiché une fois déconnecté.
- Notifications locales, programmées sur l'appareil, sans serveur de notifications. Leur objet reste à décider avant de commencer ce point.

### 8.10 bis Plus tard, hors version initiale

Ces points demandent des fonctions natives supplémentaires ou un service en ligne à part : Siri et Spotlight, synchronisation application fermée, notifications push, intégrations Alfred et Raycast, registre public de plugins avec outil en ligne de commande, imports Evernote, Apple Notes, Notion, Bear et Kindle, extension de capture web.

### 8.11 Écarts assumés par rapport à l'application de référence

- Pas de chiffrement de bout en bout en V1 : le serveur MCP doit lire les notes. En contrepartie, la récupération de mot de passe existe.
- Synchronisation par notre protocole (section 6), pas par CouchDB.
- Sur téléphone, application web installable ; une application native à usage personnel la complète (8.10 ter), sans passer par les stores. Sur ordinateur, application web et application de bureau Tauri.

## 8 bis. Identité visuelle

Le dossier `calepin-notes-logo-kit/` (fourni à côté de ce fichier) contient le logo, les icônes et les favicons. Copie `web/` dans les fichiers publics de la SPA et référence ces fichiers dans le manifeste PWA et le `<head>`. N'en redessine aucun.

**Esprit** : doux, clair, accueillant. Fond crème, aucun aplat sombre, interface dense, filets de 1 px jaune pâle, pastels pour classer, une seule couleur d'action.

**Couleurs (à déclarer comme jetons dans la configuration Tailwind et dans `shared/brand.ts`)**

| Jeton           | Hex     | Usage                                        |
| --------------- | ------- | -------------------------------------------- |
| `accent`        | #E8573A | action principale, sélection, accent         |
| `accent-strong` | #C4442B | fonds portant du texte clair, texte d'accent |
| `sun`           | #F6C445 | accent secondaire                            |
| `mint`          | #8FD9BC | pastel de classement                         |
| `lavender`      | #C9BEF2 | pastel de classement                         |
| `rose`          | #F6CAD6 | pastel de classement                         |
| `surface-muted` | #FCF1CC | fonds doux, barre latérale                   |
| `line`          | #F5DF9B | bordures                                     |
| `page`          | #FFFBF2 | fond principal                               |
| `ink`           | #2A1F14 | texte                                        |
| `ink-soft`      | #6A5A3E | texte secondaire                             |

- Jamais de texte clair de petite taille sur `accent` : contraste insuffisant, utiliser `accent-strong`.
- Tout texte respecte un contraste d'au moins 4,5:1.
- Chaque carnet et chaque tag reçoit une couleur pastel (menthe, lavande, rose, soleil), affichée en tuile arrondie à côté du titre.
- Mode sombre : dérivé de ces jetons ; le mode clair est l'identité de référence.
- Thèmes optionnels (chacun en clair et en sombre) : les mêmes jetons portent les couleurs d'une palette ouverte, avec un jeton `selected` pour la ligne sélectionnée. Graphite : gris neutres et accent bleu de la palette Tailwind CSS. Nord, Solarized, Catppuccin (Latte et Mocha) et Gruvbox : palettes du même nom. Toutes sont sous licence MIT ; nom, auteur, licence et source de chacune sont consignés dans `shared/src/brand.ts`.
- Mêmes seuils de contraste pour tous les thèmes. Quand la couleur d'une palette ne les atteint pas dans son rôle, elle est ajustée au plus juste et l'écart est noté à côté de la valeur.

**Typographies (auto-hébergées, jamais chargées depuis un CDN)**

- Nunito 800 et 900 : nom du produit et titres
- Inter 400, 500, 600 : interface et texte des notes
- JetBrains Mono 400, 500 : code, étiquettes, métadonnées

**Formes et densité** : texte d'interface de 14 px sur des lignes de 20 px, rayon de 7 px pour les contrôles et de 12 px pour les grands blocs, bordures de 1 px, lignes de 28 px dans les listes, colonnes accolées séparées par un filet. Sur écran tactile, zones tactiles d'au moins 44 px.

## 9. API serveur

- `POST /api/auth/register`, `POST /api/auth/verify-email`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` (session par cookie, protection CSRF)
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `PATCH /api/account` (e-mail, mot de passe, langue), `DELETE /api/account` (suppression du compte et de toutes ses données après confirmation par mot de passe, effective sous 30 jours)
- Une variable d'environnement `REGISTRATION_OPEN` permet de fermer l'inscription publique tant que le produit n'est pas lancé.
- E-mails transactionnels (vérification, réinitialisation) via `@adonisjs/mail`, fournisseur configurable par variable d'environnement.
- `POST /api/sync/push`, `GET /api/sync/pull`
- `GET /api/notes/:id/revisions`, `POST /api/notes/:id/revisions/:revisionId/restore`
- `GET/POST/DELETE /api/tokens` (gestion des jetons MCP depuis les réglages)
- `GET /api/export` (archive ZIP de toutes les données du compte, qui sert aussi de droit à la portabilité RGPD)
- Limitation de débit par compte et par adresse IP sur l'inscription, la connexion, la sync et le MCP.

**Assistant IA en ligne**

- Les appels au fournisseur d'IA partent directement de l'appareil de l'utilisateur avec sa propre clé. La clé n'est jamais envoyée ni stockée sur notre serveur : trousseau du système dans l'application de bureau, stockage local du navigateur dans l'application web, avec un avertissement clair.
- Un interrupteur général désactive toute fonction d'IA en ligne.
- Les prompts personnalisés et les réglages non secrets (fournisseur, modèle, adresse du service) suivent le compte. La clé d'API et l'interrupteur général restent propres à chaque appareil. À la première synchronisation, les prompts déjà présents sur l'appareil sont ajoutés à ceux du compte, sans doublon.
- Quand l'adresse d'un service personnalisé a été changée sur un autre appareil, chaque appareil affiche la nouvelle adresse avec un bouton « Utiliser cette adresse ». Ni la clé ni le texte des notes ne partent avant cette confirmation. Les fournisseurs proposés par leur nom ne sont pas concernés.

**Préparation à l'offre payante (sans paiement en version 1)**

- Un service unique `PlanService` répond à « ce compte a-t-il droit à X ? » (nombre de jetons MCP, quota de stockage, accès au MCP). Tout le code passe par lui ; en version 1 il autorise tout.
- Prévoir l'emplacement d'un module de facturation (Stripe) et de ses webhooks, sans l'implémenter.
- Pages statiques : conditions d'utilisation, politique de confidentialité, mentions légales (contenu provisoire à compléter par moi).
- Journaux sans contenu de notes ni données personnelles inutiles.

**Offre payante (phase 17)**

Une offre gratuite et une seule offre payante, « Pro », à 5 € par mois ou 45 € par an, TTC, vendue dans tous les pays que le prestataire de paiement permet.

|                                         | Gratuit                                 | Pro                              |
| --------------------------------------- | --------------------------------------- | -------------------------------- |
| Notes, synchronisation, mode hors ligne | illimités                               | illimités                        |
| Jetons MCP                              | 2, en lecture ou en lecture et écriture | illimités                        |
| Images                                  | 50 Mo au total, 1 Mo par fichier        | 2 Go au total, 10 Mo par fichier |
| Historique                              | 50 versions par note                    | 500 versions par note            |

- Les comptes créés avant l'ouverture de l'offre payante gardent un nombre de jetons MCP illimité.
- Un compte qui repasse de Pro à Gratuit ne perd aucune note ni image : tout reste lisible, seuls les nouvelles images et les nouveaux jetons au-delà des limites sont refusés. L'historique est ramené à 50 versions par note après 30 jours.
- Toutes ces limites sont lues dans `PlanService`, jamais dans une condition locale.
- Le paiement passe par un revendeur officiel (« merchant of record »), qui facture le client et gère la TVA de chaque pays : Stripe Managed Payments.
- L'auto-hébergement par des tiers n'est pas autorisé.

## 10. Serveur MCP

- Monté sur `POST /mcp` dans l'application AdonisJS, transport Streamable HTTP, mode sans état.
- Authentification par jeton `Authorization: Bearer`. Chaque jeton appartient à un utilisateur et ne donne accès qu'à ses notes. Un jeton `read` ne voit que les outils de lecture.
- Les jetons sont stockés hachés, affichés une seule fois à la création, révocables, avec date de dernière utilisation.
- Interrupteur du compte (§8.7) : l'offre est vérifiée d'abord, puis l'interrupteur ; coupé, `/mcp` répond 403 `E_MCP_DISABLED`, quel que soit le jeton. Un agent ne peut pas changer l'interrupteur avec son jeton.
- Prévoir l'architecture pour ajouter OAuth plus tard (nécessaire pour certains clients distants), sans l'implémenter maintenant.

**Outils**

- `search_notes(query, tag?, notebook?, status?, limit?)` : plein texte PostgreSQL + `pg_trgm`
- `read_note(id)`
- `list_notebooks()`, `list_tags()`, `create_notebook(name, parent?)`, `rename_notebook(id, name)`, `create_tag(name, color?)`
- `create_note(title, body, notebook?, tags?, status?)`
- `list_attachments(note_id)`, `read_attachment(id)` (métadonnées seules au-delà de 3,5 Mo), `add_attachment(note_id, filename, data)`
- `update_note(id, base_revision, title?, body?, status?, tags?)` : refuse si `base_revision` est périmée et renvoie la version actuelle
- `append_to_note(id, text)`
- `set_status(id, status)`

**Règles**

- Toute écriture MCP passe par la même logique que la sync (révision, `sync_seq`, entrée dans `note_revisions` avec le nom du jeton comme auteur) pour apparaître sur mes appareils au prochain tirage.
- Pas d'outil de suppression définitive : un agent peut seulement mettre à la corbeille (`trash_note(id)`).
- Chaque appel d'outil alimente `agent_activity`, et toute écriture positionne `agent_unread` sur la note.
- Fournir dans le README la commande de connexion pour Claude Code (`claude mcp add --transport http ...` avec l'en-tête du jeton).

## 11. Phases de livraison

1. **Socle** : monorepo, AdonisJS + PostgreSQL via Docker Compose, SPA Vue servie par Adonis, fichier de marque, i18n français et anglais, comptes (inscription, vérification d'e-mail, connexion, mot de passe oublié), cloisonnement par utilisateur avec ses tests, intégration continue (lint, types, tests).
2. **Données locales** : schéma Dexie, magasins Pinia, carnets, tags, statuts, liste de notes, corbeille. Tout fonctionne sans serveur.
3. **Éditeur et rendu** : CodeMirror 6, modes, Shiki, Mermaid, KaTeX, enregistrement automatique.
4. **Synchronisation** : tests d'abord, puis push, pull, conflits, indicateur d'état, historique des révisions.
5. **PWA hors ligne** : service worker, manifeste, stockage persistant, export ZIP, tests Playwright en mode hors ligne.
6. **Recherche et palette de commandes**, raccourcis clavier, modèles de notes.
7. **Serveur MCP** et gestion des jetons.
8. **Mobile et finitions** : mise en page téléphone, thèmes, accessibilité clavier, performances.
9. **Images et pièces jointes** : collage, dépôt, stockage, synchronisation, redimensionnement, visionneuse.
10. **Thèmes et finitions d'éditeur** : mode sombre dérivé des jetons, thèmes par variables CSS, thèmes de couleurs supplémentaires, sélecteur visuel de thèmes et étape « Personnalisez », extraits GitHub, récupération des titres d'URL, statistiques d'activité.
11. **Assistant IA en ligne** : réglages du fournisseur, modification d'une sélection, préréglages, suggestions en texte fantôme.
12. **Import, partage et sécurité du compte** : import Markdown et HTML, partage par lien public, double authentification, modèles et carnets de départ.
13. **Compte et préparation commerciale** : réglages du compte, suppression de compte, export complet, `PlanService`, pages légales, limitation de débit par compte.
14. **Application de bureau** : emballage Tauri, raccourcis globaux, barre système, fenêtre séparée, glisser-déposer vers un terminal, serveur HTTP local, mode présentation.
15. **Plugins** : API, chargement des plugins locaux, `init.js` et `styles.css`, documentation et deux plugins d'exemple.
16. **Déploiement** : Dockerfile de production, Caddy (HTTPS automatique), sauvegarde quotidienne de PostgreSQL avec rotation, README d'installation sur un VPS, compilation et signature des installateurs de bureau.
17. **Offre payante** : licence du code, limites par offre, paiement et webhooks, écran d'abonnement, page de tarifs, textes juridiques (section 9, « Offre payante »).
18. **Application native de téléphone** : prototype iOS dans le simulateur puis sur un iPhone, stockage et secrets, partage, widget, notifications locales, puis Android (8.10 ter). Plan : `docs/mobile-app-plan.md`.

Chaque phase couvre tous les points de la section 8 qui la concernent. À la fin de chaque phase, donne la liste des points de la section 8 couverts et restants. Le produit n'est considéré comme livré qu'une fois toute la section 8 couverte, hors 8.10 bis.

## 12. Critères d'acceptation

- En mode avion, je peux ouvrir l'application installée, créer, modifier, classer et rechercher des notes ; tout est synchronisé au retour du réseau.
- Une même note modifiée hors ligne sur deux appareils ne perd aucun contenu.
- La frappe reste fluide dans une note de 10 000 lignes, et la liste reste fluide avec 5 000 notes.
- Une note créée par Claude Code via le MCP apparaît sur mon téléphone au prochain tirage, avec l'auteur visible dans l'historique.
- Deux comptes créés sur la même instance ne voient jamais les données l'un de l'autre, et la suppression d'un compte efface toutes ses données.
- Changer le nom du produit ne demande de modifier que `shared/brand.ts`.
- Tous les tests passent, et `docker compose up` suffit à lancer l'ensemble en local.

## 13. Hors périmètre de la version initiale

Les points de la section 8.10 bis, le chiffrement de bout en bout, le partage de notes en équipe, le paiement et la facturation (seulement préparés, livrés en phase 17), la publication d'applications natives sur les stores, OAuth pour le MCP, l'interface d'administration.

## 14. Avant de commencer

Pose-moi tes questions, notamment sur : le gestionnaire de paquets (npm ou pnpm), le nom de domaine de production, le fournisseur d'e-mails transactionnels, et tout point de ce document qui te paraît risqué ou contradictoire. Propose ensuite le plan détaillé de la phase 1 et attends ma validation.
