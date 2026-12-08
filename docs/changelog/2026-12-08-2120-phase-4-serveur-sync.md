# 2026-12-08 — Phase 4 : serveur de synchronisation

Mise en place du protocole de SPEC §6 côté serveur. La conception est décrite dans `docs/sync-protocol.md`, et les correctifs de la revue dans `2026-12-08-2009-phase-4-correctifs-revue-serveur.md`.

## Tables

- `notebooks`, `notes`, `tags`, `note_tags` et `templates` ont les champs communs (`revision`, `sync_seq`, horodatages, `deleted_at`) et un index `(user_id, sync_seq)`. Elles ont aussi :
  - des clés étrangères entre entités ;
  - une contrainte `CHECK` sur `notes.status`, générée depuis `noteStatuses` ;
  - des index uniques partiels sur le nom de tag (par utilisateur) et sur le lien note-tag.
- `note_revisions` : une ligne à chaque modification acceptée du titre ou du corps, auteur `user`, les 50 dernières conservées par note.
- `sync_mutations` : réponse mémorisée de chaque mutation, pour l'idempotence.
- Chaque table a son modèle (portée propriétaire), sa factory, et des données de démo dans le seeder (alice@ et bob@example.test).

## Routes

- `POST /api/sync/push` : jusqu'à 100 mutations, chacune dans sa transaction sous un verrou consultatif par utilisateur. Chaque mutation est acceptée, rejetée (`not_found`, `invalid`, `duplicate`), ou renvoie un conflit avec la version serveur complète.
- `GET /api/sync/pull?since=&limit=` : changements de toutes les tables triés par `sync_seq` (500 par défaut, 1 000 au plus), lus dans un seul instantané REPEATABLE READ. La réponse contient `next_seq` et `has_more`.
- `GET /api/notes/:id/revisions`, `GET /api/notes/:id/revisions/:revisionId` et `POST /api/notes/:id/revisions/:revisionId/restore`. La restauration passe par le même chemin d'écriture qu'une mutation acceptée.
- `user_id`, `revision` et `sync_seq` venant du client sont ignorés. Une entité d'un autre utilisateur est traitée comme inexistante : `not_found` ou 404.
- Analyse JSON : les chaînes ne sont plus nettoyées de leurs espaces et une chaîne vide n'est plus transformée en `null`, pour que le corps des notes reste intact. Les mots de passe sont donc pris tels quels.

## Tests

Les tests obligatoires de SPEC §6 sont couverts côté API, et ont été écrits avant l'implémentation :
- rejeu d'une poussée ;
- coupure au milieu d'un lot ;
- conflits ;
- suppression contre modification ;
- pagination sur 5 000 notes ;
- cloisonnement complet entre deux utilisateurs.
