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
- `tags.color` : contrainte `CHECK` générée depuis `pastelTokens` (comme `notes.status` depuis `noteStatuses`).
- `sync_mutations` :
  - colonnes : `user_id`, `mutation_id`, `fingerprint`, `result jsonb`, `created_at` ;
  - clé primaire `(user_id, mutation_id)`, index sur `created_at` (purge) ;
  - mémorise la réponse de chaque mutation pour l'idempotence ;
  - `fingerprint` : sha256 hexadécimal de `entity|id|op|base_revision|JSON canonique de data` (clés d'objets triées à toutes les profondeurs ; `base_revision` nul écrit `null`), calculé par `mutationFingerprint` (`server/app/helpers/sync_fingerprint.ts`).

### Fenêtre d'idempotence et purge

- Les réponses enregistrées sont conservées **30 jours** (`syncMutationRetentionDays`), puis supprimées par `node ace sync:purge-mutations [--days=30]`.
- En production, la commande tourne une fois par jour depuis le planificateur (cron ou équivalent de l'hébergeur), par exemple `15 3 * * * node ace sync:purge-mutations` dans le conteneur du serveur. La mise en place réelle arrive avec le déploiement (phase 16).
- Une poussée rejouée après la fenêtre n'est plus reconnue : elle est traitée comme neuve. Les règles de révision la rendent sans danger : une modification déjà appliquée porte une `base_revision` dépassée et donne `conflict` ; une création déjà faite trouve l'identifiant pris et donne `conflict` ; rien n'est écrit deux fois.

### Garde commune des routes de sync et de révisions

- Toutes les routes de sync (`push`, `pull`) et de révisions (liste, détail, restauration) exigent la session, puis l'en-tête `X-Expected-User: <id utilisateur>` (`expectedUserHeader` dans `shared/src/sync.ts`) : l'identifiant du compte auquel appartiennent les données locales du client.
- En-tête **absent ou différent** de l'utilisateur de la session : **409** `{ code: 'E_SESSION_USER_MISMATCH', message }` (`syncErrorCodes.sessionUserMismatch`), sans rien lire ni écrire. Un en-tête absent donne aussi 409, et non 400 : le client n'a qu'un seul cas à traiter (arrêter la synchronisation de cette base locale et recharger l'état de session). Sans session, la réponse reste 401.
- Cas visé : deux onglets ouverts ; l'onglet 2 se déconnecte de A et se connecte en B ; l'onglet 1 enverrait sinon la base locale de A avec le cookie de B.
- Middleware de route `expectedUser()` (`server/app/middleware/expected_user_middleware.ts`), placé juste après `auth()`.

### Limites de débit (SPEC §9)

| Limiteur | Clé | Requêtes par minute | Routes |
| --- | --- | --- | --- |
| `sync_ip` | adresse IP | 1 200 | `push`, `pull` |
| `sync_push` | utilisateur | 120 | `push` |
| `sync_pull` | utilisateur | 600 | `pull` (premier chargement d'un gros compte : une page après l'autre) |
| `revisions_ip` | adresse IP | 300 | liste, détail, restauration |
| `revisions` | utilisateur | 60 | liste, détail, restauration |

- Dépassement : 429 `E_TOO_MANY_REQUESTS`.
- Derrière le proxy de production, la clé IP doit venir de `trustProxy` (configuration HTTP d'AdonisJS), à régler au déploiement : sans elle, toutes les requêtes semblent venir du proxy et partagent la limite par IP.

### Taille des requêtes

- JSON limité à **1 Mo** sur toutes les routes (413 au-delà, avant lecture du corps quand `Content-Length` est fourni), sauf `POST /api/sync/push` : **20 Mo**.
- Le client découpe ses lots sous `maxPushBytes` (16 Mio de JSON sérialisé, `shared/src/sync.ts`) en plus de la limite de 100 mutations ; la marge couvre l'échappement et les arrondis.
- Le bodyparser d'AdonisJS n'a qu'une limite globale : `server/app/middleware/body_parser_middleware.ts` remplace celui du noyau dans la pile du routeur et applique la grande limite aux seules routes de `largeJsonBody` (`config/bodyparser.ts`).

### Poussée `POST /api/sync/push`

- Au plus 100 mutations par appel (VineJS), traitées dans l'ordre, chacune dans sa propre transaction.
- Chaque transaction prend un verrou consultatif par utilisateur (`pg_advisory_xact_lock`). Les valeurs de `sync_seq` d'un même utilisateur sont ainsi validées dans l'ordre croissant, et un tirage ne saute jamais une modification validée plus tard avec une valeur plus petite. Les écritures MCP (phase 7) prendront le même verrou.
- Pour chaque mutation :
  1. Si `mutation_id` est déjà connu pour cet utilisateur :
     - même empreinte (`fingerprint`) : le résultat enregistré est renvoyé tel quel ;
     - empreinte différente (autre mutation sous le même identifiant) : `rejected` / `invalid`, sans toucher à la ligne enregistrée ni à l'entité.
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
     - une chaîne contenant le caractère NUL (`\u0000`), que PostgreSQL ne peut pas stocker ;
     - une date hors des années 0001 à 9999 une fois ramenée en UTC ;
     - une référence absente ou appartenant à un autre utilisateur ;
     - un cycle dans l'arbre des carnets, ou plus de 100 ancêtres ;
     - toute valeur que PostgreSQL refuse malgré la validation (erreur de données ou de contrainte, SQLSTATE de classe 22 ou 23) : la mutation est appliquée dans un point de sauvegarde, annulée seule, enregistrée comme `invalid`, et les mutations suivantes du lot sont traitées. Une mutation empoisonnée ne bloque donc jamais la file du client par une erreur 500 répétée. Les autres erreurs (connexion, sérialisation…) restent des 500 : elles sont passagères et la poussée sera rejouée.
  5. Doublons : un nom de tag déjà pris donne `rejected` / `duplicate` avec le tag existant dans `server` ; un lien note-tag identique à un lien vivant donne `rejected` / `duplicate` avec ce lien dans `server`.
  6. Version serveur sur un rejet : un `rejected` / `invalid` porte la version serveur actuelle de l'entité dans `server` **quand l'utilisateur possède déjà cette entité** (mise à jour refusée, cycle de carnets…), pour que le client la réécrive localement et cesse de diverger. Une création refusée n'a pas de `server`. Un `not_found` n'en a jamais.
- Champs acceptés depuis le client : les champs métier de l'entité, ainsi que `created_at` et `updated_at` (heure de la modification locale, utilisée pour trier). `user_id`, `revision` et `sync_seq` sont toujours fixés par le serveur.
- Le serveur ne fusionne jamais : il accepte, signale un conflit ou rejette. La fusion se fait sur le client, qui connaît la version de base.

### Tirage `GET /api/sync/pull?since=<seq>&limit=<n>`

- `limit` vaut 500 par défaut, 1 000 au maximum.
- Renvoie les entités de l'utilisateur dont `sync_seq > since`, toutes tables confondues, triées par `sync_seq`. Les suppressions logiques sont comprises.
- Renvoie aussi `next_seq` (le dernier `sync_seq` du lot, ou `since` si le lot est vide) et `has_more`.
- `since` est un entier de 0 à `Number.MAX_SAFE_INTEGER` (422 au-delà).

### Révisions

- `GET /api/notes/:id/revisions` → `NoteRevisionsResponse` `{ revisions: NoteRevisionSummary[] }` : les 50 dernières révisions, la plus récente en tête, **sans le corps** : `id`, `note_id`, `revision`, `title`, `author`, `created_at`, `body_length` (longueur du corps en caractères Unicode).
- `GET /api/notes/:id/revisions/:revisionId` → `NoteRevisionResponse` `{ revision: NoteRevision }` : une révision avec son corps.
- `POST /api/notes/:id/revisions/:revisionId/restore` → `NoteRestoreResponse` `{ note: Note }` :
  - réécrit le titre et le corps de la note avec ceux de la révision, selon la même logique qu'une mutation acceptée (nouvelle révision, nouveau `sync_seq`, nouvelle ligne d'historique) ;
  - renvoie la note.
- Note absente, supprimée ou d'un autre utilisateur : 404 `E_NOTE_NOT_FOUND`. Révision inconnue, d'une autre note ou d'un autre utilisateur : 404 `E_NOTE_REVISION_NOT_FOUND`.
- L'élagage au-delà de 50 révisions est une seule requête `DELETE … WHERE id IN (SELECT id … ORDER BY revision DESC, created_at DESC OFFSET 50)`.

### Risque accepté : oracle d'existence des identifiants

- La clé primaire des entités est l'`id` seul, global à tous les utilisateurs, et choisi par le client. Une création sur un identifiant déjà pris par un autre utilisateur répond `rejected` / `not_found` (et non `conflict`, réservé aux entités de l'utilisateur) : la réponse ne dit rien de la ligne, mais distingue en théorie « identifiant libre » (création acceptée) de « identifiant pris ailleurs ».
- Risque accepté, sans passer à des clés composites `(user_id, id)` : les identifiants sont des UUID v7 (74 bits aléatoires), impossibles à deviner, et ne sont jamais montrés à un autre utilisateur (aucun partage en v1). Connaître un identifiant étranger suppose de l'avoir déjà obtenu par ailleurs, et l'oracle n'apprend alors que son existence, jamais son contenu ni son propriétaire.
- À revoir si un partage entre comptes apparaît.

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
