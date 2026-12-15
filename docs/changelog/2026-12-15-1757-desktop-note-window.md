# 2026-12-15 — Application de bureau : une note dans sa propre fenêtre

Tranche de la phase 14 (SPEC §8.10), issue #107 : Cmd+Maj+N (Ctrl+Maj+N hors macOS) ouvre une nouvelle note dans une fenêtre à elle ; les fenêtres partagent la même base locale et la même synchronisation.

## Comportement

- Nouvelle commande `note.newWindow` « Nouvelle note dans une fenêtre » / « New note in a window », raccourci `mod+shift+n`, contexte `app` : elle crée la note dans le carnet où « Nouvelle note » l'aurait mise (carnet affiché, sinon carnet par défaut ; étiquette ou statut de la vue repris), puis l'ouvre dans une fenêtre séparée. La fenêtre principale garde ce qu'elle affichait. La commande n'existe que dans l'application de bureau : sur le web elle n'apparaît ni dans la palette ni dans la liste des raccourcis. Raccourci personnalisable comme les autres.
- La fenêtre de note charge la même SPA sur la route `/note-window/:id` : l'éditeur seul (titre, carnet, statut, étiquettes, corps, aperçu) avec l'indicateur de synchronisation, sans barre latérale ni liste. Son titre suit celui de la note. Cmd+Maj+N y ouvre encore une autre fenêtre ; les autres raccourcis de l'écran des notes n'y sont pas actifs.
- Sans identifiant (`/note-window`), la page crée une note dans le carnet par défaut et remplace la route par `/note-window/<id>`, pour qu'un rechargement garde la note : c'est le point d'entrée prévu pour l'icône de la barre système et les raccourcis globaux (#105), côté Rust `note_window::request`.
- Une note déjà ouverte dans une fenêtre ramène cette fenêtre au premier plan au lieu d'en ouvrir une deuxième.
- Fermer une fenêtre de note la ferme vraiment : l'application continue, la fenêtre principale ne bouge pas (ni masquée ni affichée).
- Session terminée ailleurs (déconnexion ou autre compte dans une autre fenêtre) ou expirée : la fenêtre de note enregistre son brouillon, arrête sa session locale et se ferme. Sur le web (un onglet ouvert sur cette route), elle revient à la page de connexion.
- Le menu de l'icône de la barre système reste piloté par la seule fenêtre principale (langue du menu, « Nouvelle note » inchangé).

## Base locale et synchronisation partagées

- Même origine pour toutes les fenêtres : même IndexedDB (Dexie), même `localStorage`, et même session serveur (le magasin de cookies du greffon HTTP appartient à l'application, pas à la fenêtre). Chaque fenêtre lit son propre jeton CSRF au premier appel, comme un onglet.
- Pas de nouveau mécanisme : chaque fenêtre se comporte comme un onglet du navigateur, cas déjà couvert par la synchronisation (docs/sync-protocol.md) :
  - le verrou Web Locks `calepin-sync-<userId>` (mode `ifAvailable`) garantit un seul cycle à la fois, toutes fenêtres confondues ; un cycle qui le trouve pris est replanifié 2 s plus tard ;
  - l'envoi des pièces jointes a aussi son verrou ;
  - les requêtes en direct de Dexie (`liveQuery`) propagent chaque écriture d'une fenêtre aux autres : la liste de la fenêtre principale montre la note tapée dans sa fenêtre, et inversement ;
  - la déconnexion d'une fenêtre est vue par les autres par l'événement `storage`.
- Le chargement de la base locale et de la sync (ouvrir, réessayer, fermer) est extrait de `HomePage` dans le composable `useLocalSession`, partagé par les deux pages.

## Natif (Tauri 2)

- `desktop/src-tauri/src/note_window.rs` : commande asynchrone `open_note_window` (une fenêtre créée dans une commande synchrone bloque sous Windows), `open` et `request` pour les menus et raccourcis natifs. Libellés `note-<id>` (une fenêtre par note) et `note-new_<n>` pour une note créée par la fenêtre elle-même ; l'identifiant est vérifié (lettres, chiffres, tirets) avant d'entrer dans un libellé ou un chemin.
- Commande déclarée dans `build.rs` ; capacités générées par `scripts/tauri_config.mjs` : la fenêtre principale reçoit `allow-open-note-window` ; une nouvelle capacité `note-window` (fenêtres `note-*`) donne le même accès au serveur et aux liens, `allow-open-note-window`, `core:window:allow-set-title` et `core:window:allow-close`, mais pas la langue du menu.
- Seule la fenêtre principale est déclarée dans `tauri.conf.json` : les fenêtres de note sont créées à l'exécution.

## Fichiers

- Créés : `desktop/src-tauri/src/note_window.rs`, `web/src/helpers/note_window.ts`, `web/src/helpers/desktop_window.ts`, `web/src/composables/useLocalSession.ts`, `web/src/composables/useNoteWindow.ts`, `web/src/pages/app/NoteWindowPage.vue`, `web/e2e/note_window.spec.ts` et les specs Vitest correspondantes.
- Modifiés : `desktop/src-tauri/src/lib.rs`, `build.rs`, `desktop/scripts/tauri_config.mjs`, `web/src/router/index.ts`, `web/src/main.ts`, `web/src/commands/app_commands.ts`, `web/src/composables/useCommands.ts`, `useNoteActions.ts` (`createNoteInView`, `createNoteInWindow`), `useKeyboardShortcuts.ts` (restriction à certaines commandes), `web/src/pages/app/HomePage.vue`, `web/src/locales/{fr,en}/commands.json`, `desktop/README.md`.

## Tests

- Rust : identifiant de note accepté ou refusé, route et libellé de fenêtre, pas de collision entre fenêtre de note et fenêtre de nouvelle note, motif de la capacité.
- `node --test` : capacités des deux types de fenêtre, accord entre le Rust, la SPA et la configuration (préfixe, route, nom de commande).
- Vitest : commande et raccourci (absents sur le web), création dans le carnet de la vue, page de la fenêtre (note de la route, nouvelle note, titre, Cmd/Ctrl+Maj+N, fermeture à la fin de session, erreur et nouvel essai), session locale, route, pont natif.
- Playwright : un second onglet sur `/note-window` joue la fenêtre de note — la note apparaît aussitôt dans la liste de la fenêtre principale, les deux affichent « Synchronisé », la note survit au rechargement ; une modification dans la fenêtre principale arrive dans la fenêtre de note.

## Non vérifié

- La fenêtre réelle sous macOS, Windows et Linux (ouverture, partage d'IndexedDB, de Web Locks et de BroadcastChannel entre deux webviews de la même application) : non essayée dans cette tranche, la logique partagée l'est par les onglets du navigateur.
