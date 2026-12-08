# Protocole de synchronisation : conception (phase 4)

Complète SPEC §6 ; en cas d'écart, SPEC.md fait foi. Ce document fixe les choix d'implémentation partagés par `server/`, `web/` et `shared/`.

## Entités synchronisées

`notebooks`, `notes`, `tags`, `note_tags`, `templates` (`syncEntities` dans `shared/src/sync.ts`). Les pièces jointes arrivent en phase 9, `agent_activity` en phase 7.

## Serveur

### Tables

- Une table par entité, avec les champs communs (SPEC §5) :
  - `id uuid` en clé primaire ;
  - `user_id` (clé étrangère vers `users`, `on delete cascade`) ;
  - `revision int` ;
  - `sync_seq bigint` ;
  - `created_at`, `updated_at`, `deleted_at`.
- Index `(user_id, sync_seq)` sur chaque table.
- Clés étrangères :
  - `notes.notebook_id` vers `notebooks.id` ;
  - `notebooks.parent_id` vers `notebooks.id` ;
  - `note_tags.note_id` et `note_tags.tag_id` vers `notes` et `tags`.
- Appartenance : le service vérifie toujours que la cible d'une référence appartient au même utilisateur.
- `tags` : index unique partiel `(user_id, lower(name)) where deleted_at is null`.
- `note_tags` : index unique partiel `(note_id, tag_id) where deleted_at is null`.
- `note_revisions`, côté serveur seulement :
  - colonnes : `id`, `user_id`, `note_id`, `revision`, `title`, `body`, `author`, `created_at` ;
  - une ligne à chaque modification acceptée qui change `title` ou `body` ;
  - les 50 dernières sont conservées par note.
- `sync_mutations` :
  - colonnes : `user_id`, `mutation_id`, `result jsonb`, `created_at` ;
  - clé primaire `(user_id, mutation_id)` ;
  - mémorise la réponse de chaque mutation pour l'idempotence.

### Poussée `POST /api/sync/push`

- Au plus 100 mutations par appel (VineJS), traitées dans l'ordre, chacune dans sa propre transaction.
- Chaque transaction prend un verrou consultatif par utilisateur (`pg_advisory_xact_lock`). Les valeurs de `sync_seq` d'un même utilisateur sont ainsi validées dans l'ordre croissant, et un tirage ne saute jamais une modification validée plus tard avec une valeur plus petite. Les écritures MCP (phase 7) prendront le même verrou.
- Pour chaque mutation :
  1. Si `mutation_id` est déjà connu pour cet utilisateur, le résultat enregistré est renvoyé tel quel.
  2. L'entité est lue dans la portée du propriétaire (`OwnedRepository`).
     - **Absente** :
       - `base_revision` doit valoir 0 ou `null` : création avec `revision = 1` ;
       - sinon : `rejected` / `not_found`. Un identifiant appartenant à un autre utilisateur donne aussi `rejected` / `not_found`.
     - **Présente** :
       - `base_revision === revision` : la mutation est acceptée ;
       - sinon : `conflict` avec la version serveur complète.
  3. Une mutation acceptée :
     - incrémente `revision` ;
     - prend `sync_seq = nextval('sync_seq')` ;
     - pour `op: delete`, pose `deleted_at` ;
     - pour une note dont le titre ou le corps a changé, écrit une ligne `note_revisions` (`author = 'user'`).
  4. Données invalides : `rejected` / `invalid`. Cela couvre :
     - un champ hors schéma ;
     - une référence absente ou appartenant à un autre utilisateur ;
     - un nom de tag en double, qui donne `rejected` / `duplicate` avec le tag existant dans `server`.
- Champs acceptés depuis le client : les champs métier de l'entité, ainsi que `created_at` et `updated_at` (heure de la modification locale, utilisée pour trier). `user_id`, `revision` et `sync_seq` sont toujours fixés par le serveur.
- Le serveur ne fusionne jamais : il accepte, signale un conflit ou rejette. La fusion se fait sur le client, qui connaît la version de base.

### Tirage `GET /api/sync/pull?since=<seq>&limit=<n>`

- `limit` vaut 500 par défaut, 1 000 au maximum.
- Renvoie les entités de l'utilisateur dont `sync_seq > since`, toutes tables confondues, triées par `sync_seq`. Les suppressions logiques sont comprises.
- Renvoie aussi `next_seq` (le dernier `sync_seq` du lot, ou `since` si le lot est vide) et `has_more`.

### Révisions

- `GET /api/notes/:id/revisions` : les 50 dernières révisions, la plus récente en tête, chacune avec `id`, `revision`, `title`, `body`, `author` et `created_at`.
- `POST /api/notes/:id/revisions/:revisionId/restore` :
  - réécrit le titre et le corps de la note avec ceux de la révision, selon la même logique qu'une mutation acceptée (nouvelle révision, nouveau `sync_seq`, nouvelle ligne d'historique) ;
  - renvoie la note.
- Une note ou une révision d'un autre utilisateur donne 404.

## Client (`web/`)

### File d'attente

- Les écritures locales ajoutent une entrée `outbox` : `{ seq, entity, id, mutation_id }`.
- Au moment de l'envoi, le moteur fige une charge par entité :
  - les entrées non figées d'une même entité sont regroupées ;
  - la mutation est construite depuis l'enregistrement actuel, avec `base_revision` égal à la `revision` locale ;
  - elle est enregistrée dans l'entrée (`payload`).
- Une charge figée est renvoyée telle quelle après une coupure : c'est l'idempotence.
- Une écriture faite pendant l'envoi crée une nouvelle entrée, envoyée au cycle suivant.

### Versions de base

- La table Dexie `bases` garde la dernière version serveur connue de chaque entité. Elle est mise à jour :
  - quand un tirage applique une version serveur ;
  - quand une mutation est acceptée : on enregistre la charge envoyée, avec sa nouvelle révision.
- Lors d'un conflit, `bases` fournit la version de départ de la fusion à trois voies.

### Cycle

1. Pousser, puis tirer, jusqu'à `has_more = false`, puis avancer le curseur `sync_state.last_seq`.
2. Le verrou `navigator.locks` `calepin-sync-<userId>` (mode `ifAvailable`) garantit un seul cycle à la fois, tous onglets confondus.
3. Déclencheurs :
   - au démarrage ;
   - à l'événement `online` ;
   - au retour au premier plan ;
   - 2 s après la dernière écriture locale ;
   - toutes les 30 s.
4. Erreur réseau ou 5xx : nouvel essai avec un délai exponentiel (2 s, 4 s… jusqu'à 5 min). Un 401 arrête la synchronisation (état `error`, motif `auth`) sans vider la file.

### Appliquer un tirage

- Une entité qui a encore une entrée dans la file n'est pas écrasée, et sa base n'est pas changée : le conflit sera traité à la poussée.
- Les autres entités sont écrites dans leur table et dans `bases`, dans une seule transaction Dexie par lot, avec le curseur.

### Résultats de poussée

- `accepted` :
  - l'entrée est retirée ;
  - la `revision` et le `sync_seq` de l'enregistrement local sont mis à jour, sans toucher à ses autres champs ;
  - la charge envoyée devient la base.
- `rejected` : l'entrée est retirée et l'erreur est journalisée, sans contenu de note. Pour `duplicate` sur un tag, le tag local est fusionné dans le tag existant :
  - les `note_tags` sont repointés vers lui ;
  - le tag local est supprimé.
- `conflict`, selon le cas :
  - **Suppression contre modification** : la modification gagne. Si le local supprime, la version serveur est reprise. Si le serveur a supprimé, la version locale est renvoyée avec `deleted_at = null` (ou `trashed_at` conservé) sur la nouvelle révision.
  - **Note** : `mergeNote(base, local, server)` (`shared/src/helpers/merge.ts`).
    - Fusion sans conflit (champs différents, ou lignes du corps différentes) : la note fusionnée est écrite avec `revision = server.revision` et renvoyée.
    - Sinon :
      - la version serveur remplace la note locale ;
      - la version locale devient une nouvelle note « Titre (conflit du JJ/MM/AAAA) » dans le même carnet, avec les mêmes tags ;
      - le conflit est enregistré dans `conflicts`.
  - **Carnet, tag, modèle, lien note-tag** : la dernière écriture gagne. La version locale est renvoyée sur `revision = server.revision`.
  - Une base absente rend toute modification du corps conflictuelle (sauf si les deux corps sont identiques).

### Carnet par défaut

- Au premier lancement, le carnet par défaut n'est créé qu'après le premier tirage complet, ou tout de suite si l'appareil est hors ligne.
- Si plusieurs carnets restent marqués par défaut après un tirage, celui dont l'identifiant est le plus petit garde la marque, et les autres la perdent par une écriture locale ordinaire.

### Indicateur

- États : `synced` (synchronisé), `pending` (n modifications en attente), `offline` (hors ligne), `error` (erreur).
- Il affiche aussi le nombre de conflits non résolus. Un clic ouvre la liste filtrée sur les conflits.

### Conflits dans l'interface

- La copie de conflit porte une pastille « Conflit » dans la liste.
- Dans la note, un bandeau propose « Ouvrir l'originale » et « Marquer comme résolu ».
- La liste peut être filtrée sur les conflits non résolus. « Marquer comme résolu » retire l'entrée `conflicts`. Supprimer la copie a le même effet.
