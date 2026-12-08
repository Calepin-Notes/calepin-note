# 2026-12-08 — Phase 4 : interface de la synchronisation

Interface de la synchronisation (SPEC §6 « Indicateur », §8.4 « Historique des révisions », `docs/sync-protocol.md` « Indicateur », « Conflits dans l'interface », « Révisions »).

## Indicateur de synchronisation

- Dans l'en-tête de l'application, à côté de l'adresse du compte (toujours visible, même barre latérale ou liste repliées ; masqué en mode sans distraction comme tout l'en-tête).
- États : « Synchronisé », « n modifications en attente », « Hors ligne », « Erreur de synchronisation », annoncés dans une région `role="status"` / `aria-live="polite"` ; icône différente par état (l'information ne repose pas sur la couleur).
- Dernière synchronisation (ou « Pas encore synchronisé »), « Synchronisation… » pendant un cycle ; bouton « Synchroniser maintenant » dont l'icône tourne pendant un cycle seulement si l'utilisateur accepte les animations (`motion-safe`).
- Nombre de conflits non résolus : un clic ouvre la liste filtrée sur les conflits (et rouvre la colonne de liste si elle était repliée).
- Sous l'en-tête, une alerte d'erreur :
  - session expirée (401) : « Se reconnecter » ferme la session locale **sans effacer la base ni la file** et ouvre la page de connexion (la page de connexion refuse un utilisateur encore connu localement, d'où ce bouton plutôt qu'un lien) ;
  - erreur serveur : « Réessayer » lance un cycle.
- Magasin `auth` : nouvelle action `forgetSession()` (oublie une session déjà close par le serveur, sans appel réseau).

## Conflits

- Pastille « Conflit » sur les copies de conflit dans la liste des notes.
- Nouvelle vue de liste `{ kind: 'conflicts' }` (titre « Conflits ») : entrée « Conflits » dans la barre latérale, affichée tant qu'il reste des conflits (ou pendant qu'on regarde cette vue), avec son compteur ; état vide « Aucun conflit à résoudre. » ; pas de bouton « Nouvelle note » dans cette vue.
- Bandeau en tête d'une copie de conflit ouverte : « Ouvrir l'originale » (absent si l'originale n'existe plus) et « Marquer comme résolu ».

## Historique des révisions

- Entrée « Historique des révisions » dans le menu d'actions de la note (Ctrl/Cmd+J) ; pas de raccourci dédié (Ctrl+H et Ctrl+Shift+H sont pris par les navigateurs).
- Boîte de dialogue large : liste des révisions (numéro, date, auteur « vous » ou nom du jeton), différences ligne à ligne entre la révision choisie et la note actuelle (lignes retirées et ajoutées colorées **et** marquées −/+, avec un libellé pour les lecteurs d'écran), titre de la révision s'il diffère.
- « Restaurer cette révision » : enregistre le brouillon, synchronise (les modifications locales partent d'abord), restaure sur le serveur, puis synchronise pour récupérer la note. « Annuler la restauration » restaure la révision qui était la plus récente juste avant.
- États : chargement, hors ligne (« nécessite une connexion »), note pas encore sur le serveur (404 `E_NOTE_NOT_FOUND`), erreur, aucune révision ; échec d'une restauration signalé.
- Client API : `GET /api/notes/:id/revisions` (`{ revisions }`) et `POST /api/notes/:id/revisions/:revisionId/restore` (`{ data: Note }`).

## Brouillon de l'éditeur

- Une version serveur qui remplace la note ouverte (tirage, conflit, restauration : sa `revision` change) n'est plus écrasée par le brouillon : les modifications non enregistrées sont fusionnées à trois voies (lignes du corps, titre entier), la version serveur gagnant là où elles se chevauchent.
- L'enregistrement du brouillon est conditionnel (`notes.saveDraft`) : refusé dans la même transaction Dexie si la note a changé de révision et que le champ enregistré n'a plus la valeur de départ ; le brouillon se recale alors sur la nouvelle version. Les enregistrements sont faits l'un après l'autre.
- Une écriture d'un autre onglet (même révision) ne change pas de comportement : le brouillon en cours garde la main.

## Design system

- `BaseDialog` : prop `size` (`default` | `wide`), ajoutée au catalogue `/design-system` avec la pastille « Conflit ».

## Tests de bout en bout

- `web/e2e/sync.spec.ts` : indicateur en attente puis synchronisé et modification conservée après rechargement et sur un second appareil ; deux contextes hors ligne modifiant la même ligne (une copie de conflit, pastille, bandeau, filtre, résolution conservée après rechargement) ; historique (différences, restauration, annulation, persistance).
- `web/e2e/notes.spec.ts` : adapté à la synchronisation réelle (un nouveau contexte tire désormais les notes des tests précédents) : attente du premier tirage, carnets propres à chaque test, vérification de l'effacement local par la liste des bases IndexedDB.

## Fichiers

- Créés : `web/src/api/notes.ts`, `web/src/helpers/{line_diff,draft_sync,note_revisions}.ts`, `web/src/composables/useNoteRevisions.ts`, `web/src/components/app/{SyncIndicator,SyncProblemAlert}.vue`, `web/src/components/notes/{ConflictBadge,ConflictBanner}.vue`, `web/src/components/history/{RevisionHistory,RevisionList,RevisionDiff}.vue`, `web/src/locales/{fr,en}/sync.json`, `web/e2e/sync.spec.ts`, avec leurs tests.
- Modifiés : `useNoteDraft`, magasins `notes`, `navigation`, `auth`, `helpers/{note_filters,note_placement}.ts`, `useViewTitle`, `NoteList`, `NoteListItem`, `NoteListToolbar`, `NotePanel`, `NoteActions`, `AppSidebar`, `HomePage`, `BaseDialog`, `DesignSystemPage`, `locales/{fr,en}/{notes,design}.json`, `web/e2e/notes.spec.ts`.
