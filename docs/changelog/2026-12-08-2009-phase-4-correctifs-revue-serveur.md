# 2026-12-08 — Phase 4 : correctifs de la revue (serveur)

Correctifs du serveur de synchronisation après relecture (`docs/sync-protocol.md`, section « Serveur »).

## Sécurité et robustesse de la poussée

- Mutations empoisonnées : les chaînes des cinq entités refusent le caractère NUL (règle VineJS `nulFreeString`) et les dates doivent tomber entre les années 0001 et 9999 en UTC. Filet de sécurité : chaque mutation est appliquée dans un point de sauvegarde ; une erreur PostgreSQL de données ou de contrainte (SQLSTATE 22xxx ou 23xxx) devient `rejected` / `invalid`, enregistrée, et les mutations suivantes du lot sont traitées. Plus de 500 qui bloque la file du client.
- Empreinte d'idempotence : `sync_mutations.fingerprint` (sha256 de `entity|id|op|base_revision|JSON canonique de data`). Un `mutation_id` rejoué avec une autre mutation donne `rejected` / `invalid` sans écraser la réponse enregistrée.
- Version serveur sur un rejet : un `rejected` / `invalid` porte `server` (version actuelle de l'entité) quand l'utilisateur la possède déjà ; jamais pour une création refusée ni pour `not_found`. Un doublon de lien note-tag renvoie le lien vivant existant dans `server`, comme pour les tags.
- Garde de session : routes de sync et de révisions protégées par l'en-tête `X-Expected-User` ; absent ou différent de l'utilisateur de la session → 409 `E_SESSION_USER_MISMATCH`, sans aucun travail.
- `since` borné à `Number.MAX_SAFE_INTEGER` (422 au-delà, au lieu d'une 500).

## Limites

- Corps JSON limité à 1 Mo partout (413), sauf `POST /api/sync/push` (20 Mo) ; constante partagée `maxPushBytes` (16 Mio) pour le découpage des lots côté client.
- Limitation de débit : par IP sur la sync (1 200/min) en plus des limites par utilisateur, séparées pour la poussée (120/min) et le tirage (600/min) ; révisions limitées par utilisateur (60/min) et par IP (300/min).

## Révisions

- `GET /api/notes/:id/revisions` ne renvoie plus les corps : `{ revisions: NoteRevisionSummary[] }` avec `body_length`.
- Nouvelle route `GET /api/notes/:id/revisions/:revisionId` → `{ revision: NoteRevision }`.
- La restauration renvoie `{ note: Note }` (au lieu de `{ data: Note }`).
- Élagage des révisions au-delà de 50 en une seule requête.

## Base de données (migrations de phase 4 modifiées, non encore déployées)

- `tags.color` : contrainte `CHECK` générée depuis `pastelTokens`.
- `sync_mutations` : colonne `fingerprint`, index sur `created_at`.

## Maintenance

- Commande `node ace sync:purge-mutations [--days=30]` : supprime les réponses de poussée plus anciennes que la fenêtre d'idempotence (30 jours). Planification quotidienne en production à mettre en place au déploiement (phase 16).
- Détection de cycle des carnets en une requête récursive (`WITH RECURSIVE`) au lieu d'une requête par ancêtre.

## Authentification

- Comportement fixé et testé depuis l'arrêt du rognage des corps JSON : un mot de passe est pris tel quel, espaces compris, à l'inscription comme à la connexion ; les e-mails restent rognés ; `locale: ""` est refusé (422).

## Fichiers

- Créés : `server/app/helpers/{text,pg_errors,sync_fingerprint,expected_user}.ts`, `server/app/validators/rules/nul_free.ts`, `server/app/middleware/{body_parser_middleware,expected_user_middleware}.ts`, `server/app/exceptions/sync_errors.ts`, `server/app/services/sync_mutation_service.ts`, `server/app/constants/sync.ts`, `server/app/transformers/note_revision_summary_transformer.ts`, `server/commands/sync_purge_mutations.ts`, `shared/src/sync.spec.ts`, et leurs tests (`tests/functional/sync/{push_robustness,expected_user,limits,sync_seq_order}.spec.ts`, `tests/functional/auth/whitespace.spec.ts`, `tests/integration/sync/{sync_integrity_service,sync_purge_mutations,schema_constraints}.spec.ts`, specs unitaires des helpers et du transformer).
- Contrats partagés (`shared/src/sync.ts`) : `maxPushBytes`, `expectedUserHeader`, `syncErrorCodes`, `NoteRevisionSummary`, `NoteRevisionResponse`, `NoteRestoreResponse` ; `NoteRevisionsResponse` contient désormais des résumés.
