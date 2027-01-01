# Protocole de synchronisation : conception (phase 4)

Complète SPEC §6 ; en cas d'écart, SPEC.md fait foi. Ce document fixe les choix d'implémentation partagés par `server/`, `web/` et `shared/`.

## Entités synchronisées

`notebooks`, `notes`, `tags`, `note_tags`, `templates`, `assistant_prompts` (`syncEntities` dans `shared/src/sync.ts`). Les pièces jointes arrivent en phase 9.

`agent_activity` (phase 7) est **tirée seulement** (`pullOnlyEntities`) : le serveur l'écrit à chaque appel d'outil MCP, sous le même verrou et avec un `sync_seq` comme les autres ; un tirage la renvoie avec les autres changements **seulement si le client la demande** (`include_activity=true`, `pullIncludeActivityParam`) : un client construit avant la phase 7 n'a pas cette table et ferait échouer toute sa page ; sans le paramètre, le curseur avance sur les seules entités synchronisées. Une poussée qui la contient est refusée en bloc (422). Le client la range telle quelle dans la table Dexie `agent_activity` (version 4 du schéma), sans base ni file, et supprime les lignes de plus de 30 jours à chaque page tirée ; le serveur purge les siennes avec `node ace agents:purge-activity`.

`assistant_prompts` (issue #134) : prompts personnalisés de l'assistant IA (`name`, `instruction`), synchronisés dans les deux sens, dernière écriture gagnante, comme `templates`.

- Le tirage ne les renvoie que si `include_assistant_prompts=1`, pour la même raison que l'activité ; le client remet son curseur à 0 une fois par appareil (`assistant_prompts_backfilled` dans `sync_state`).
- Table Dexie `assistant_prompts` (version 12 du schéma).
- Reprise des prompts d'avant la synchronisation : au démarrage, avant le premier cycle, le client range dans Dexie et dans la file ceux de `localStorage`, avec leur identifiant, puis efface l'entrée. Un identifiant déjà connu (même supprimé) ou un contenu identique est ignoré : la reprise peut être rejouée.
- Deux appareils qui apportent le même prompt chacun de leur côté : après un tirage, les prompts de même nom et de même consigne sont réduits au plus petit `id`, comme chaque appareil le ferait.

Le fournisseur, les modèles et l'adresse personnalisée de l'assistant ne sont pas une entité : ils sont sur le compte (`users.assistant_settings`, `PATCH /api/account`), avec le signal `account_changed`. Contrairement au thème, seuls les champs changés sont envoyés (un modèle à la fois) et le serveur les fusionne, la ligne du compte verrouillée : un changement fait hors ligne n'écrase pas les autres champs changés ailleurs ; sur un même champ, la dernière écriture gagne. Ni la clé ni l'interrupteur général ne quittent l'appareil. Une adresse personnalisée changée sur un autre appareil n'est appelée qu'une fois confirmée sur celui-ci.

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
  - les 50 dernières sont conservées par note, 500 avec l'offre Pro.
- `note_task_checks`, côté serveur seulement (voir « Tâches cochées ») :
  - colonnes : `id`, `user_id`, `note_id`, `checked_at` (heure de l'appareil), `count`, `created_at` (réception) ;
  - clés étrangères `on delete cascade` : purger une note efface ses coches ;
  - index `(user_id, created_at, id)`, l'ordre de lecture des statistiques.
- `tags.color` : contrainte `CHECK` générée depuis `pastelTokens` (comme `notes.status` depuis `noteStatuses`).
- `sync_mutations` :
  - colonnes : `user_id`, `mutation_id`, `fingerprint`, `result jsonb`, `created_at` ;
  - clé primaire `(user_id, mutation_id)`, index sur `created_at` (purge) ;
  - mémorise la réponse de chaque mutation pour l'idempotence ;
  - `fingerprint` : sha256 hexadécimal de `entity|id|op|base_revision|JSON canonique de data` (clés d'objets triées à toutes les profondeurs ; `base_revision` nul écrit `null`), calculé par `mutationFingerprint` (`server/app/helpers/sync_fingerprint.ts`).

### Fenêtre d'idempotence et purge

- Les réponses enregistrées sont conservées **30 jours** (`syncMutationRetentionDays`), puis supprimées par `node ace sync:purge-mutations [--days=30]`.
- En production, le worker (`node ace queue:work`, service `worker` de `docker/docker-compose.prod.yml`) fait cette purge chaque nuit à 3 h 15, heure de Paris : job `PurgeSyncMutations`, planifié dans `server/start/scheduler.ts`. La commande reste disponible pour une purge à la main.
- Une poussée rejouée après la fenêtre n'est plus reconnue : elle est traitée comme neuve. Les règles de révision la rendent sans danger : une modification déjà appliquée porte une `base_revision` dépassée et donne `conflict` ; une création déjà faite trouve l'identifiant pris et donne `conflict` ; rien n'est écrit deux fois.

### Garde commune des routes de sync et de révisions

- Toutes les routes de sync (`push`, `pull`) et de révisions (liste, détail, restauration) exigent la session, puis l'en-tête `X-Expected-User: <id utilisateur>` (`expectedUserHeader` dans `shared/src/sync.ts`) : l'identifiant du compte auquel appartiennent les données locales du client.
- En-tête **absent ou différent** de l'utilisateur de la session : **409** `{ code: 'E_SESSION_USER_MISMATCH', message }` (`syncErrorCodes.sessionUserMismatch`), sans rien lire ni écrire. Un en-tête absent donne aussi 409, et non 400 : le client n'a qu'un seul cas à traiter (arrêter la synchronisation de cette base locale et recharger l'état de session). Sans session, la réponse reste 401.
- Cas visé : deux onglets ouverts ; l'onglet 2 se déconnecte de A et se connecte en B ; l'onglet 1 enverrait sinon la base locale de A avec le cookie de B.
- Middleware de route `expectedUser()` (`server/app/middleware/expected_user_middleware.ts`), placé juste après `auth()`.

### Limites de débit (SPEC §9)

| Limiteur       | Clé         | Requêtes par minute | Routes                                                                |
| -------------- | ----------- | ------------------- | --------------------------------------------------------------------- |
| `sync_ip`      | adresse IP  | 1 200               | `push`, `pull`                                                        |
| `sync_push`    | utilisateur | 120                 | `push`                                                                |
| `sync_pull`    | utilisateur | 600                 | `pull` (premier chargement d'un gros compte : une page après l'autre) |
| `revisions_ip` | adresse IP  | 300                 | liste, détail, restauration                                           |
| `revisions`    | utilisateur | 60                  | liste, détail, restauration                                           |

- Dépassement : 429 `E_TOO_MANY_REQUESTS`.
- Derrière le proxy de production, la clé IP doit venir de `trustProxy` (configuration HTTP d'AdonisJS), à régler au déploiement : sans elle, toutes les requêtes semblent venir du proxy et partagent la limite par IP.

### Taille des requêtes

- JSON limité à **1 Mo** sur toutes les routes (413 au-delà, avant lecture du corps quand `Content-Length` est fourni), sauf `POST /api/sync/push` : **20 Mo**.
- Le client découpe ses lots sous `maxPushBytes` (16 Mio de JSON sérialisé, `shared/src/sync.ts`) en plus de la limite de 100 mutations ; la marge couvre l'échappement et les arrondis.
- Le bodyparser d'AdonisJS n'a qu'une limite globale : `server/app/middleware/body_parser_middleware.ts` remplace celui du noyau dans la pile du routeur et applique la grande limite aux seules routes de `largeJsonBody` (`config/bodyparser.ts`).

### Poussée `POST /api/sync/push`

- Au plus 100 mutations par appel (VineJS), traitées dans l'ordre, chacune dans sa propre transaction.
- Chaque transaction prend un verrou consultatif par utilisateur (`pg_advisory_xact_lock`). Les valeurs de `sync_seq` d'un même utilisateur sont ainsi validées dans l'ordre croissant, et un tirage ne saute jamais une modification validée plus tard avec une valeur plus petite. Les écritures MCP prennent le même verrou, par `EntityWriteService` : révision, `sync_seq`, historique dont l'auteur est le jeton (`author_kind = token`), et `agent_unread = true` sur la note.
- Les **outils de lecture** MCP (`writes: false` dans `ToolRunner`) lisent hors de ce verrou, dans un seul instantané `REPEATABLE READ`, puis le prennent le temps d'écrire leur ligne `agent_activity` : une recherche lente ne retarde pas les poussées du même utilisateur (#47). Un jeton révoqué pendant la lecture donne `E_TOKEN_REVOKED`, sans les données ; une lecture en erreur n'écrit pas d'activité.
- `update_note` vérifie `base_revision` sur la ligne de la note seulement (titre, corps, statut) : les liens `note_tags` ne changent pas la révision de la note, donc `tags` remplace l'ensemble tel qu'il est au moment de l'appel (dernière écriture gagnante), comme l'indique la description de l'outil.
- Aucune écriture MCP ne dépasse `entityFieldLimits` : `append_to_note` et les champs d'un modèle (titre, corps, tags, chemin de carnet) sont vérifiés avant d'écrire (`E_FIELD_TOO_LONG`), sinon la note ne pourrait plus être resynchronisée depuis les apps.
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
     - pour une note dont le titre ou le corps a changé, écrit une ligne `note_revisions` (`author = 'user'`) ;
     - pour une note dont le corps a changé, enregistre ses tâches cochées (voir « Tâches cochées »).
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
- Champs fixés à la création (`templates.catalog_key`) : le client ne les envoie que dans la mutation de création, et seulement s'ils ne sont pas nuls ; un champ absent garde sa valeur côté serveur. Un serveur plus ancien que le client refuse les clés qu'il ne connaît pas : sans cette règle, chaque modification d'un tel modèle serait refusée et la version du serveur réécrite par-dessus.
- Le serveur ne fusionne jamais : il accepte, signale un conflit ou rejette. La fusion se fait sur le client, qui connaît la version de base.

### Tirage `GET /api/sync/pull?since=<seq>&limit=<n>`

- `limit` vaut 500 par défaut, 1 000 au maximum.
- Renvoie les entités de l'utilisateur dont `sync_seq > since`, toutes tables confondues, triées par `sync_seq`. Les suppressions logiques sont comprises.
- Renvoie aussi `next_seq` (le dernier `sync_seq` du lot, ou `since` si le lot est vide) et `has_more`.
- `since` est un entier de 0 à `Number.MAX_SAFE_INTEGER` (422 au-delà).

### Révisions

- `GET /api/notes/:id/revisions` → `NoteRevisionsResponse` `{ revisions: NoteRevisionSummary[] }` : les 50 dernières révisions (500 avec l'offre Pro), la plus récente en tête, **sans le corps** : `id`, `note_id`, `revision`, `title`, `author`, `created_at`, `body_length` (longueur du corps en caractères Unicode).
- `GET /api/notes/:id/revisions/:revisionId` → `NoteRevisionResponse` `{ revision: NoteRevision }` : une révision avec son corps.
- `POST /api/notes/:id/revisions/:revisionId/restore` → `NoteRestoreResponse` `{ note: Note }` :
  - réécrit le titre et le corps de la note avec ceux de la révision, selon la même logique qu'une mutation acceptée (nouvelle révision, nouveau `sync_seq`, nouvelle ligne d'historique), mais sans compter de tâche cochée ;
  - renvoie la note.
- Note absente, supprimée ou d'un autre utilisateur : 404 `E_NOTE_NOT_FOUND`. Révision inconnue, d'une autre note ou d'un autre utilisateur : 404 `E_NOTE_REVISION_NOT_FOUND`.
- L'élagage au-delà du nombre de révisions de l'offre (`PlanService.maxNoteRevisions`) est une seule requête `DELETE … WHERE id IN (SELECT id … ORDER BY revision DESC, created_at DESC OFFSET n)`.
- Après la fin de l'offre Pro, un compte garde ses 500 révisions 30 jours. Ensuite, chaque écriture d'une note ramène son historique à 50, et le job `PurgeExcessRevisions` (chaque nuit à 4 h 15, ou `node ace revisions:purge-excess`) s'occupe des notes que personne ne modifie.

### Tâches cochées

Les statistiques d'activité (SPEC §8.4) comptent une tâche le jour où elle est cochée sur l'appareil (issue #119). Une poussée ne porte que le corps final : comparer deux corps à la réception daterait du jour de la synchronisation tout ce qui a été coché hors ligne.

- **Mutation** : `task_checks?: { at, count }[]` (`LoggedTaskChecks`, `shared/src/sync.ts`), à côté de `data` et non dedans. Un serveur plus ancien ignore ce champ, alors qu'une clé inconnue dans `data` ferait refuser la note. Il n'entre pas dans l'empreinte ; un rejeu renvoie la réponse enregistrée et n'enregistre donc rien deux fois.
- **À l'acceptation**, dans la transaction de la mutation (`EntityWriteService`, `server/app/helpers/task_checks.ts`) :
  - champ présent : une ligne `note_task_checks` par élément ; une liste vide dit que rien n'a été coché ;
  - champ absent (ancien client) ou mal formé (plus de 1 000 éléments, date illisible, `count` hors de 1 à 10 000) : le serveur compare l'ancien corps au nouveau et date de la réception. La note n'est jamais refusée pour ce champ ;
  - date dans le futur, ou plus ancienne que la fenêtre de 371 jours : remplacée par l'heure de réception. Une horloge fausse à l'intérieur de la fenêtre reste crue.
- **Ne comptent jamais** : une restauration de révision, l'écriture d'un agent, une tâche déjà cochée à la création de la note, le texte modifié d'une tâche déjà cochée (`taskChanges`, `shared/src/helpers/task_checks.ts`).
- **Lecture** `GET /api/stats/task-checks?since=` : `{ checks: [{ id, note_id, at, count }], next_since, has_more }`. `at` est l'heure de l'appareil ; le curseur suit la réception, pour qu'une coche ancienne arrivée tard ne soit pas sautée.
- **Côté client, journal des coches** : chaque écriture d'une note range dans son entrée `outbox` ce qu'elle a changé (`task_log` : tâches cochées, ajoutées cochées, décochées, retirées, avec l'heure ; `web/src/helpers/task_log.ts`). Ce journal contient le texte des tâches et reste sur l'appareil. Quand la charge est figée, il est rejoué : une tâche cochée puis décochée ne compte pas, une tâche cochée coupée puis recollée non plus. Une entrée sans journal (écrite par une ancienne version) fait omettre le champ.
- **Côté client, cache** : la table locale `task_checks` se complète depuis le curseur. Le serveur n'annonce pas les coches parties avec une note purgée : une fois par jour au plus, à l'ouverture des statistiques, le client relit tout l'historique et retire les entrées non reçues. Un échec en cours de route ne retire rien. Les entrées sans `note_id`, venues d'un serveur antérieur, restent jusqu'à leur sortie de la fenêtre.
- « Supprimer définitivement » ne pose qu'une suppression logique : les coches de la note comptent encore, jusqu'à sa purge réelle.

### Risque accepté : oracle d'existence des identifiants

- La clé primaire des entités est l'`id` seul, global à tous les utilisateurs, et choisi par le client. Une création sur un identifiant déjà pris par un autre utilisateur répond `rejected` / `not_found` (et non `conflict`, réservé aux entités de l'utilisateur) : la réponse ne dit rien de la ligne, mais distingue en théorie « identifiant libre » (création acceptée) de « identifiant pris ailleurs ».
- Risque accepté, sans passer à des clés composites `(user_id, id)` : les identifiants sont des UUID v7 (74 bits aléatoires), impossibles à deviner, et ne sont jamais montrés à un autre utilisateur (aucun partage en v1). Connaître un identifiant étranger suppose de l'avoir déjà obtenu par ailleurs, et l'oracle n'apprend alors que son existence, jamais son contenu ni son propriétaire.
- À revoir si un partage entre comptes apparaît.

## Client (`web/`)

### File d'attente

- Les écritures locales ajoutent une entrée `outbox` : `{ seq, entity, id, mutation_id }`, plus `task_log` pour une note (voir « Tâches cochées »). Elles passent par `runWrite` (`web/src/db/writes.ts`), qui enchaîne des promesses Dexie : une fonction `async` native attendue dans une transaction peut la laisser se valider trop tôt (`PrematureCommitError`).
- Les titres, corps et noms sont tronqués aux limites de `entityFieldLimits` (`shared`) dans les stores, sans couper un caractère en deux (`web/src/helpers/field_limits.ts`) ; les champs de saisie portent le `maxlength` correspondant (titre de note 1 000, nom de carnet 200, nom de tag 100). Un titre de copie (« (copie) », « (conflit du …) ») est raccourci pour que le suffixe tienne.
- Au moment de l'envoi, le moteur fige une charge par entité :
  - les entrées non figées d'une même entité sont regroupées ;
  - la mutation est construite depuis l'enregistrement actuel, avec `base_revision` égal à la `revision` locale ;
  - elle est enregistrée dans l'entrée (`payload`), avec son rang d'envoi (`send_order`).
- Une charge figée est renvoyée telle quelle après une coupure, **dans l'ordre de son premier envoi** (`send_order`) : c'est l'idempotence.
- Une écriture faite pendant l'envoi crée une nouvelle entrée, envoyée au cycle suivant.

### Copie de la file dans un fichier (application de téléphone)

Le système peut effacer le stockage d'une vue web quand la place manque ; il n'efface pas les fichiers de l'application (SPEC §8.10 ter). L'application de téléphone garde donc une copie de ce qui n'existe que sur l'appareil.

- **Contenu** (`web/src/db/outbox_backup.ts`) : les entrées `outbox`, charges figées comprises, les échecs de `sync_failures`, les enregistrements visés et leurs bases. Un fichier par compte, `outbox/<user_id>.json` dans le dossier de données de l'application, remplacé d'un coup (`desktop/src-tauri/src/outbox_backup.rs`).
- **Écriture** : à chaque changement (`liveQuery`), une à la fois ; seul le dernier état est écrit. Le fichier est effacé quand il n'y a plus rien à envoyer, et à la déconnexion avec effacement des données locales.
- **Retour** : à l'ouverture d'une base sans la marque `outbox_backup_followed` dans `sync_state` (nouvelle, ou effacée par le système), avant le premier cycle. Une base marquée est en avance sur le fichier, qui est ignoré. Les `mutation_id` sont conservés : une modification déjà reçue par le serveur n'est pas appliquée deux fois. Les bases le sont aussi : la fusion à trois voies marche encore.
- **Base effacée pendant que l'application tourne** : sans la marque, le fichier n'est plus touché ; son contenu revient à la prochaine ouverture. Un élément modifié entre-temps garde sa nouvelle version.
- **Fichier illisible** : il est laissé en place tant qu'il n'y a rien de nouveau à garder.
- **Images** (issue #518) : le fichier liste aussi les pièces jointes `pending` et `failed`, et les suppressions de `attachment_deletions`. Les octets de chaque image sont dans un fichier à part, `outbox/<user_id>/<id>`, écrit une seule fois, après le texte, et effacé une fois l'image envoyée. Au retour, les images reviennent une par une, avant le texte et la marque : une application arrêtée au milieu reprend à l'ouverture suivante. Une image sans fichier, ou illisible, est laissée de côté ; le reste revient. L'envoi repart avec le même `id` et le même SHA-256 : un fichier déjà reçu par le serveur n'est pas doublé.

### Ordre d'envoi

- Les groupes figés passent d'abord, dans l'ordre de `send_order` ; les autres suivent dans l'ordre de la file (premier `seq` du groupe).
- Une entité qui référence une **création** encore en attente (carnet parent, carnet d'une note, note et tag d'un lien) fait d'abord passer cette création, récursivement. Le reste garde l'ordre des écritures : une suppression ou un renommage écrit avant une création part avant elle. Ainsi :
  - supprimer le lien `(note, tag)` puis le recréer envoie la suppression d'abord, et le serveur ne répond pas `duplicate` ;
  - renommer le tag « a » en « b » puis créer un tag « a » envoie le renommage d'abord.
- Pour tenir avec une longue file (5 000 entrées et plus), le lot ne charge que les enregistrements des groupes retenus et de leurs dépendances, dans une transaction en lecture ; seule l'écriture des charges figées prend une courte transaction `rw` sur `outbox`.

### Taille et découpage des lots

- Un lot compte au plus 100 mutations et `maxPushBytes` octets de JSON, avec toujours au moins une mutation.
- Lot refusé en bloc (400, 413 ou 422) : il est coupé en deux moitiés renvoyées l'une après l'autre ; une mutation seule encore refusée est marquée en échec (motif `request`) et la file continue.
- 401 : la synchronisation s'arrête (motif `auth`). 409 `E_SESSION_USER_MISMATCH` (en-tête `X-Expected-User` qui ne correspond plus à la session) : arrêt aussi (motif `account`). Dans les deux cas « Synchroniser maintenant » ne relance rien : seule une nouvelle connexion le fait. La file n'est jamais vidée.
- 429 : traité comme une erreur serveur, sans découpage. Le nouvel essai attend ce que demande `Retry-After` (voir « Cycle »).
- Une poussée en échec (serveur ou stockage local) n'empêche pas le tirage du même cycle ; l'erreur est signalée ensuite.

### Versions de base

- La table Dexie `bases` garde la dernière version serveur connue de chaque entité. Elle est mise à jour :
  - quand un tirage applique une version serveur ;
  - quand une mutation est acceptée : on enregistre la charge envoyée, avec sa nouvelle révision ;
  - quand un rejet porte la version serveur (voir plus bas) ;
  - quand une restauration de révision renvoie la note.
- Lors d'un conflit, `bases` fournit la version de départ de la fusion à trois voies.

### Cycle

1. Pousser, puis tirer, jusqu'à `has_more = false`, puis avancer le curseur `sync_state.last_seq`.
2. Le verrou `navigator.locks` `calepin-sync-<userId>` (mode `ifAvailable`) garantit un seul cycle à la fois, tous onglets confondus. Un cycle qui trouve le verrou pris (`busy`) est replanifié 2 s plus tard, pas 30 s.
3. Déclencheurs :
   - au démarrage ;
   - à l'événement `online` ;
   - au retour au premier plan ;
   - 2 s après la dernière écriture locale ;
   - toutes les 30 s.
4. Erreur réseau, 5xx ou 429 : nouvel essai avec un délai exponentiel (2 s, 4 s… jusqu'à 5 min).
5. 429 avec `Retry-After` (issue #16) : l'attente demandée remplace le délai exponentiel. Elle est lue en secondes ou en date HTTP (comptée depuis l'en-tête `Date` de la réponse s'il est là, l'horloge de l'appareil pouvant être fausse) et bornée entre 2 s et 5 min ; une valeur illisible compte comme absente. Aucun déclencheur ne la raccourcit, retour du réseau ou au premier plan compris ; seul « Synchroniser maintenant » essaie tout de suite, et un cycle réussi y met fin. L'app de bureau suit la même règle : son transport natif rend les en-têtes de la réponse.

### Appliquer un tirage

- Une entité qui a encore une entrée dans la file n'est pas écrasée, et sa base n'est pas changée : le conflit sera traité à la poussée.
- Les autres entités sont écrites dans leur table et dans `bases`, dans une seule transaction Dexie par lot, avec le curseur.

### Résumés de notes (table locale `note_summaries`, phase 8)

- La table Dexie `note_summaries` (version 5 du schéma) garde, pour chaque note, tous ses champs sauf `body`, plus `excerpt` (première ligne utile du corps). Elle est **purement locale** : jamais poussée, jamais tirée, sans base ni entrée de file. La table `notes` reste la seule source de la sync, inchangée.
- Elle suit `notes` automatiquement : un middleware DBCore de Dexie (`web/src/db/note_summaries.ts`) ajoute `note_summaries` à toute transaction en écriture qui touche `notes`, et répète chaque écriture ou suppression réussie de `notes` sur les résumés, dans la même transaction. Écritures locales, tirages, résultats de poussée et copies de conflit la tiennent donc à jour sans code particulier ; une transaction annulée n'en laisse aucune trace.
- La mise à niveau vers la version 5 remplit la table à partir des notes stockées : les données hors ligne (file d'attente, curseur, bases) des utilisateurs existants ne changent pas.
- La liste de notes ne lit que les résumés : enregistrer un brouillon ne relit plus le corps de toutes les notes (SPEC §12). La note ouverte a sa propre requête en direct (`observeNote`), et la recherche plein texte lit les corps dans Dexie à la demande (`readNotes`) pour son index.

### Résultats de poussée

- `accepted` :
  - l'entrée est retirée, ainsi qu'un éventuel échec enregistré pour l'entité ;
  - la `revision` et le `sync_seq` de l'enregistrement local sont mis à jour, sans toucher à ses autres champs ;
  - la charge envoyée devient la base.
- `rejected` : l'entrée est retirée et le rejet est journalisé (entité, identifiant, motif, jamais de contenu), puis selon le cas (`rejectionAction`, `web/src/helpers/sync_results.ts`) :
  - **création de tag en `duplicate`** : le tag local est fusionné dans le tag existant (liens repointés, tag local supprimé) ;
  - **création de lien note-tag en `duplicate`** : le lien existant renvoyé dans `server` est adopté, le lien local est retiré ;
  - **doublon d'un élément en cours de suppression locale, ou d'un tag en cours de renommage local**, ou mutation qui référence une création rejetée ou reportée dans le même lot : la mutation est remise en file (nouvel identifiant) et renvoyée plus tard, sans fusion ;
  - **`invalid` avec `server`** (mise à jour refusée, cycle de carnets) : la version serveur est réécrite localement et devient la base ;
  - **autre cas** (création refusée, renommage en doublon, `not_found`…) : l'entité reste sur l'appareil et est inscrite dans la table `sync_failures` (`[entity+id]`, motif, date). L'indicateur affiche « n éléments n'ont pas pu être synchronisés » avec le type et le titre ou le nom de chacun ; la note, le carnet ou le tag porte aussi un badge « Non synchronisé » dans la liste et la barre latérale (issue #15). Une nouvelle modification renvoie l'entité ; acceptée, elle sort de la liste. Les entités qui en dépendent (notes d'un carnet refusé…) y figurent aussi.
- `conflict`, selon le cas :
  - **Suppression contre modification** : la modification gagne. Si le local supprime, la version serveur est reprise. Si le serveur a supprimé, la version locale est renvoyée avec `deleted_at = null` (ou `trashed_at` conservé) sur la nouvelle révision.
  - **Note** : `mergeNote(base, local, server)` (`shared/src/helpers/merge.ts`).
    - Fusion sans conflit (champs différents, ou lignes du corps différentes) : la note fusionnée est écrite avec `revision = server.revision` et renvoyée.
    - Sinon :
      - la version serveur remplace la note locale ;
      - la version locale devient une nouvelle note « Titre (conflit du JJ/MM/AAAA) » dans le même carnet, avec les mêmes tags ;
      - le conflit est enregistré dans `conflicts`.
  - **Carnet, tag, modèle, lien note-tag** : la dernière écriture gagne. La version locale est renvoyée sur `revision = server.revision`.
  - Le journal des coches suit la version locale : il est repris par la note fusionnée ou renvoyée, sans les tâches que la version serveur a déjà cochées, ou par la copie de conflit.
  - Une base absente rend toute modification du corps conflictuelle (sauf si les deux corps sont identiques).

### Échange de noms de tags

- Un tag refusé en `duplicate` parce que le tag qui porte ce nom va le libérer (suppression ou renommage local en attente) est remis en file, derrière lui, au lieu d'être fusionné ou marqué en échec (`web/src/helpers/tag_renames.ts`, issue #14).
- Quand des tags s'échangent leurs noms (« a » ↔ « b », ou un cercle plus long), aucun ordre ne convient : l'un d'eux passe d'abord par un nom intermédiaire unique (« b (uuid) »), poussé avant les autres, puis prend son nom. Le nom local ne change pas ; un autre appareil peut voir le nom intermédiaire jusqu'à la fin de l'échange.

### Liens d'une note remise en état

- Supprimer une note pour de bon supprime aussi ses liens note-tag. Quand la version locale l'emporte (`restore_local`), l'appareil lui rend les tags qu'il avait (`web/src/sync/restored_links.ts`, issue #19).
- Les liens à rendre sont notés dans `sync_state` (`note_links_to_restore`) : ceux encore vivants au moment du conflit, et ceux qu'un tirage a supprimés alors que la note attendait encore sa poussée.
- Ils ne sont remis en file qu'après un tirage complet, quand toutes les suppressions sont connues, et un cycle suit aussitôt pour les pousser. Restent supprimés : le lien d'un tag supprimé entre-temps (le tag n'est pas recréé), et un lien retiré sur cet appareil. Une note qui n'avait pas été supprimée n'est pas concernée.

### Brouillon de l'éditeur

- Le brouillon en cours de frappe est rebasé sur la version de la note quand un tirage ou une fusion la change.
- Si une ligne du brouillon chevauche ou touche une ligne changée par ailleurs, il n'est plus jeté : la partie qui se fusionne proprement reste dans la note ouverte, et le brouillon entier est gardé comme copie de conflit (« Titre (conflit du …) », avec les tags), listée dans les conflits.

### Carnet par défaut

- Au premier lancement, le carnet par défaut n'est créé qu'après le premier tirage complet (indicateur `initial_pull_done`), ou dès qu'un cycle échoue faute de réseau (appareil hors ligne). `navigator.onLine` et l'événement `offline` ne suffisent pas : ils peuvent annoncer « hors ligne » alors que le serveur répond, et l'appareil créerait un second carnet par défaut avant d'avoir tiré celui du compte (issue #185).
- Si le premier cycle trouve le verrou pris (un autre onglet synchronise) ou échoue côté serveur, la création attend que `initial_pull_done` passe à vrai (observé par `liveQuery`), au lieu de créer un carnet en double.
- Si plusieurs carnets restent marqués par défaut après un tirage, celui dont l'identifiant est le plus petit garde la marque, et les autres la perdent par une écriture locale ordinaire.

### Session et onglets

- Chaque requête de sync et de révisions porte `X-Expected-User` (l'utilisateur du moteur) : si la session du navigateur a changé de compte, le serveur répond 409 et le moteur s'arrête (motif `account`, message « Un autre compte s'est connecté dans ce navigateur »).
- Application de bureau : une fenêtre de note (`/note-window/<id>`, issue #107) est un onglet de plus pour ce protocole : même origine, même base locale, son propre moteur qui prend son tour par le même verrou, et les écritures des autres fenêtres reçues par `liveQuery`.
- Un onglet est prévenu par l'événement `storage` quand un autre onglet se déconnecte ou change de compte : il enregistre son brouillon, arrête la synchronisation et revient à la page de connexion. La file reste dans la base locale du compte et part à la prochaine connexion de ce compte.

### Indicateur

- États : `synced` (synchronisé), `pending` (n modifications en attente), `offline` (hors ligne), `error` (erreur). Le groupe porte le nom accessible « État de la synchronisation ».
- Seuls les passages à `offline` ou `error` et les images refusées sont annoncés aux lecteurs d'écran, dans une région `status` à part, après 1 s de stabilité ; le compteur de modifications en attente n'est pas annoncé.
- Il affiche le nombre de conflits non résolus de tout le compte. Un clic quitte l'espace de travail actif et ouvre la liste filtrée sur les conflits, pour que chaque conflit compté y figure. Le nom accessible du bouton commence par son texte visible (WCAG 2.5.3).
- Il affiche aussi les éléments en échec de synchronisation (voir « Résultats de poussée »).
- Images (issue #71) : le nombre d'images à envoyer remplace la date de dernière synchronisation ; celles que le serveur a refusées (`upload_state` à `failed`) sont listées, fichier et note, avec « Réessayer » qui les remet à `pending` et relance la file tout de suite. Une image refusée que plus aucune note ni aucun modèle ne montre n'est plus listée ; elle reste sur l'appareil, car annuler la modification la fait revenir (issue #72).

### Conflits dans l'interface

- La copie de conflit porte une pastille « Conflit » dans la liste.
- Dans la note, un bandeau propose « Ouvrir l'originale » et « Marquer comme résolu ». Si l'originale est à la corbeille ou supprimée, le bandeau le dit.
- La liste peut être filtrée sur les conflits non résolus. « Marquer comme résolu » retire l'entrée `conflicts`. Supprimer la copie a le même effet.

### Historique des révisions

- Par défaut, la révision sélectionnée est la plus récente dont le corps diffère de la note actuelle (au plus 5 corps chargés pour la trouver). Un corps qui ne se charge pas affiche une erreur ; le sélectionner à nouveau relance le chargement.
- Le diff ligne à ligne suit l'algorithme de Myers (O((N+M)·D)) avec un plafond de 1 000 lignes modifiées : au-delà, il affiche tout l'ancien texte en retrait puis tout le nouveau en ajout. Les suites de lignes inchangées sont repliées en gardant 3 lignes de contexte, avec un bouton « n lignes inchangées ».
- Restaurer ne passe jamais par-dessus des modifications non envoyées : le client enregistre le brouillon, lance un cycle (en attendant celui en cours), et ne restaure que si ce cycle a fini `synced` et qu'aucune entrée de la file ne vise la note. Sinon il affiche « La synchronisation est occupée », « La restauration demande une connexion » ou « Cette révision ou cette note n'existe plus sur le serveur ».
- La note renvoyée par le serveur est écrite dans Dexie avec sa base, sans entrée de file. « Annuler la restauration » n'est proposé que tant que la note est encore à la révision restaurée.

### Pertes connues

- Une copie de conflit ne porte jamais `agent_unread` (décision de l'issue #18) : elle contient la version locale de l'utilisateur ; la modification de l'agent est dans la version serveur, qui garde sa marque.
- Une note remise en état ne retrouve pas un lien note-tag dont la suppression arrive au serveur après le tirage qui suit le conflit (poussée de la suppression coupée entre la note et ses liens).

## Signaux temps réel (phase 7)

- Canal SSE par utilisateur `users/<id>` (AdonisJS Transmit, routes `/__transmit/*` derrière la session ; un autre compte ne peut pas s'y abonner).
- Messages sans contenu de note (`RealtimeMessage`) : `agent_activity` (action, note, nom du jeton) fait clignoter la note ; `changed` signale de nouvelles données. Les deux déclenchent un cycle 300 ms plus tard (`afterServerSignalMs`), sauf pendant un repli après erreur.
- Le serveur envoie `changed` après une poussée dont au moins une mutation est acceptée, et après chaque outil MCP qui a réellement écrit (un appel qui ne change rien est enregistré comme une lecture, sans `changed`).
- Chaque poussée porte l'en-tête `X-Sync-Client` (`syncClientHeader`, UUID propre à l'onglet) ; le `changed` qu'elle provoque le renvoie en `origin`, et l'onglet émetteur l'ignore : son cycle tire juste après la poussée.
- `account_changed` (issue #130) : le thème de couleur du compte a changé (`PATCH /api/account`, même en-tête `X-Sync-Client`, même `origin`). Il ne déclenche pas de cycle : l'app relit `GET /api/auth/me` et n'en prend que le thème, aussi à chaque réabonnement au canal (un signal a pu se perdre). Un choix de l'appareil encore à envoyer (`account.pendingUpdate`) l'emporte ; une réponse plus vieille qu'un choix fait entre-temps est relue. Les onglets d'un même navigateur se suivent par l'événement `storage` de `appearance.palette`, sans rien renvoyer au serveur. Le mode clair ou sombre reste propre à l'appareil.
- Les données passent toujours par le tirage : un signal manqué ne perd rien, le tirage périodique de 30 s reste en place.
- App de bureau (issue #112) : le flux SSE et les POST d'abonnement passent par le transport natif (commande `api_fetch`, issue #113) ; `TransportEventSource` (`web/src/api/transport_event_source.ts`) lit le corps de la réponse par morceaux, découpe les événements `text/event-stream` et se reconnecte après 3 s, comme un `EventSource`.
- Transport en mémoire par défaut (une instance). Avec plusieurs instances, `TRANSMIT_TRANSPORT=postgres` relaie les diffusions et les abonnements par PostgreSQL `LISTEN`/`NOTIFY` (`server/app/transports/postgres_transport.ts`, issue #225) : le flux et l'abonnement d'une même application peuvent toucher deux instances différentes. Un message de plus de 7999 octets est refusé par `NOTIFY` ; le transport le journalise et l'abandonne (les signaux font quelques dizaines d'octets).

## Pièces jointes (phase 9, serveur)

- `attachments` est une entité **tirée seulement** (comme `agent_activity`) : ligne synchronisée standard (`revision`, `sync_seq`, `deleted_at`) plus `note_id`, `filename`, `mime_type`, `size_bytes`, `sha256`. Une poussée qui la contient est refusée en entier (422). Le tirage ne la renvoie que si `include_attachments=1` (`pullIncludeAttachmentsParam`), comme `include_activity` pour l'activité.
- Le fichier voyage hors de la file de mutations : `PUT /api/attachments/:id` (corps brut ; en-têtes `Content-Type`, `X-Attachment-Note-Id`, `X-Attachment-Filename` encodé en URL, `X-Attachment-Sha256`), `GET /api/attachments/:id` (octets), `DELETE /api/attachments/:id` (204).
- Le `PUT` est idempotent : même `id` et même SHA-256 renvoie 200 avec les métadonnées (c'est la reprise : le client renvoie le fichier entier), un SHA-256 différent ou un `id` supprimé renvoie 409. Le premier dépôt renvoie 201. Le `sync_seq` de la ligne est pris sous le verrou par utilisateur des écritures de sync, comme pour une note.
- **File d'envoi du client** (`web/src/attachments/uploader.ts`) : une erreur réseau arrête la passe et toute la file attend le délai exponentiel ; une erreur 5xx ou une note encore inconnue du serveur (404) ne fait attendre que ce fichier. Un fichier dont la note est encore dans la file de synchronisation n'est pas envoyé du tout : la file le regarde de nouveau après 2 s, 4 s… puis toutes les 30 s, sans limite d'essais. Un 429 (issue #426) arrête aussi la passe, car la limite est par utilisateur : la file reprend après `Retry-After`, lu et borné comme pour le cycle (voir « Cycle »), ou après le délai exponentiel sans cet en-tête. Ni le retour du réseau, ni une nouvelle image, ni le délai propre à un fichier ne raccourcit l'attente demandée ; seul « Réessayer » sur une image refusée relance tout de suite. Les fichiers restent `pending`, jamais en échec à cause d'un 429. L'app de bureau suit la même règle.
- Refus : type hors liste (415), octets qui ne correspondent pas au type annoncé (signature, 415), plus de 1 Mo, ou 10 Mo avec l'offre Pro (413 `E_ATTACHMENT_TOO_LARGE`), quota de 50 Mo par compte, ou 2 Go avec l'offre Pro, fichiers supprimés exclus (413 `E_ATTACHMENT_QUOTA_EXCEEDED`), SHA-256 faux (422 `E_ATTACHMENT_CHECKSUM_MISMATCH`), note d'un autre compte, supprimée ou absente (404).
- Le `DELETE` pose `deleted_at` (nouveau `sync_seq` : les autres appareils le voient au tirage) et supprime le fichier. Une note supprimée par une poussée (`deleted_at`) emporte ses pièces jointes : les lignes reçoivent le `deleted_at` de la note, mais les fichiers restent sur le disque. Si une mutation acceptée ressuscite la note (une modification l'emporte sur une suppression), les lignes tombées avec elle (même `deleted_at`) sont restaurées, avec un nouveau `sync_seq` ; celles supprimées seules restent supprimées. La corbeille (`trashed_at`) n'y touche pas.
- **Purge des pièces jointes** (issue #68, `AttachmentPurgeService`, job `PurgeUnusedAttachments` chaque nuit à 4 h, ou `node ace attachments:purge-unused [--days=30]`) : une pièce jointe que plus rien ne cite (`attachment:<id>` dans une note, corbeille comprise, dans une révision de son historique ou dans un modèle) est d'abord datée (`unreferenced_since`, colonne interne, sans nouvelle révision ni `sync_seq`). Citée de nouveau, elle perd cette date ; après 30 jours sans référence, elle reçoit `deleted_at` et les appareils la retirent au tirage. Les fichiers sont effacés 30 jours après `deleted_at`, et ceux qu'aucune ligne ne connaît après 24 h. Une note remise en état après ces 30 jours revient donc sans ses images. Le client ne supprime rien quand la référence est effacée à la main dans l'éditeur (issue #72) : annuler reste possible, la purge s'en charge.
- Un `PUT` rejoué avec le même id mais une autre note répond 409. Un corps sans `Content-Length` est lu jusqu'à la taille permise par l'offre puis abandonné aussitôt (413) ; un `Content-Length` non numérique est refusé. Le fichier écrit par un envoi est supprimé si la transaction est annulée.
- `GET /api/attachments/:id` ajoute `Content-Security-Policy: default-src 'none'; sandbox` et `Vary: Cookie`. Cache : `Cache-Control: private, no-cache` et `ETag` (SHA-256 du fichier, entre guillemets) ; un `If-None-Match` qui correspond renvoie 304 sans corps, mais seulement après la vérification d'appartenance (une pièce jointe étrangère reste un 404).
- **Contrat du curseur** : `since` est un curseur global (`sync_seq`), identique pour toutes les entités. Une ligne `attachments` plus ancienne que le curseur n'est donc jamais renvoyée à un client qui a tiré sans `include_attachments`, puis l'active : le serveur ne le rattrape pas. Un client qui active `include_attachments` pour la première fois (ou après avoir tiré sans) **doit refaire un tirage complet depuis `since=0`** avec le drapeau, puis reprendre son curseur. Les lignes déjà connues sont fusionnées sans effet (idempotent). Le serveur ne garde pas de curseur par entité.
- L'ajout d'une pièce jointe par MCP (`add_attachment`) n'écrit que la ligne `attachments` : la révision et le `sync_seq` de la note ne bougent pas. Seule la poussée de synchronisation pose des tombstones sur les pièces jointes d'une note supprimée.
- Fichiers : `<ATTACHMENTS_DIR>/<user_id>/<id>` (défaut `storage/attachments`), écriture atomique. À sauvegarder avec la base.

## Partage par lien public (SPEC §8.8, serveur)

- `shared_notes` est une entité **tirée seulement** (comme `attachments`) : ligne synchronisée standard (`revision`, `sync_seq`, `deleted_at`) plus `note_id`, `public_slug`, `revoked_at`. L'`id` (UUID v7) et le slug sont créés par le serveur. Une poussée qui la contient est refusée en entier (422). Le tirage ne la renvoie que si `include_shares=1` (`pullIncludeSharesParam`).
- **Contrat du curseur** : le même que pour `include_attachments`. Un client qui active `include_shares` pour la première fois (ou après avoir tiré sans) doit refaire un tirage complet depuis `since=0` avec le drapeau.
- **Client** : table Dexie `shared_notes` (version 9 du schéma, index `note_id`), remplie telle quelle par le tirage, sans base ni file d'attente. `ensurePullBackfill` remet le curseur à 0 une fois par appareil et par drapeau (`attachments_backfilled`, `shares_backfilled` dans `sync_state`) ; un nouvel appareil pose les deux d'un coup. Après une création ou une révocation, la SPA range tout de suite la ligne répondue (ou marque la ligne révoquée) dans Dexie, sans passer par l'outbox ; le tirage suivant la remplace par la version du serveur.
- Le lien se crée et se révoque en ligne, hors de la file de mutations, derrière la session et les mêmes gardes que l'historique d'une note : `POST /api/notes/:id/share` (201 `{ share }` à la création, 200 `{ share }` avec le lien existant si la note est déjà partagée), `DELETE /api/notes/:id/share` (204, aussi quand il n'y a rien à révoquer). Note absente, d'un autre compte, supprimée ou dans la corbeille : 404 `E_NOTE_NOT_FOUND`.
- Au plus un lien non révoqué par note (index unique partiel). La révocation pose `revoked_at`, incrémente `revision` et prend un nouveau `sync_seq` sous le verrou par utilisateur ; la ligne reste. Un nouveau partage après révocation crée une nouvelle ligne avec un nouveau slug : un ancien lien ne revit jamais.
- Chaque écriture réelle (création, révocation) envoie le signal temps réel `changed`, avec en `origin` l'en-tête `X-Sync-Client` de la requête s'il est présent. Un appel qui ne change rien n'envoie rien.
- Le slug : 16 octets aléatoires en base64url (22 caractères, `publicSlugPattern`, contrainte `CHECK` en base).
- Routes publiques, sans compte, limitées par adresse IP : `GET /api/shared/:slug` (`{ note: { title, body, updated_at } }`, l'état courant de la note) et `GET /api/shared/:slug/attachments/:id` (octets d'une pièce jointe vivante dont le `note_id` est la note partagée). Tout le reste répond le même 404 `E_SHARED_NOTE_NOT_FOUND` : slug mal formé ou inconnu, lien révoqué, note dans la corbeille ou supprimée, compte supprimé (`users.deleted_at`), pièce jointe d'une autre note. Une note sortie de la corbeille redevient lisible par son lien.
- En-têtes des réponses publiques, erreurs comprises : `X-Robots-Tag: noindex, nofollow` et `Cache-Control: private, no-store`. Les images portent `Cache-Control: private, no-cache` et un `ETag` : le navigateur les garde mais les revalide à chaque usage, donc une image cesse d'être servie dès la révocation (le 304 n'est répondu qu'après toutes les vérifications). La page `/s/<slug>` de la SPA porte aussi `X-Robots-Tag`.
- La suppression définitive d'une note ou d'un compte emporte ses liens par cascade. Une note supprimée logiquement (`deleted_at`) garde sa ligne `shared_notes`, mais son lien répond 404.
