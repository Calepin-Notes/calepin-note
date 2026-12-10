# 2026-12-10 : pièces jointes, seconde revue (serveur)

- `readLimited` (`server/app/helpers/request_body.ts`) : écoute `close` à la place de l'évènement déprécié `aborted` ; un flux fermé avant sa fin rejette au lieu de rester pendu.
- `AttachmentService` : deux comptes qui créent le même UUID en même temps ne donnent plus une 500. La violation de clé primaire (23505) devient `AttachmentNotFoundError` (404), comme un id déjà pris.
- `GET /api/attachments/:id` : `Cache-Control: private, no-cache` (au lieu de `immutable`) avec `ETag` (SHA-256 du fichier) ; `If-None-Match` correspondant renvoie 304, après la vérification d'appartenance. `Vary: Cookie` conservé. Helper `server/app/helpers/etag.ts`.
- `AttachmentStorage.write` : le fichier temporaire est supprimé si l'écriture ou le renommage échoue.
- Protocole de synchronisation : le curseur `since` est global ; un client qui active `include_attachments` après avoir tiré sans doit refaire un tirage depuis `since=0` (documenté dans `docs/sync-protocol.md` et `shared/src/sync.ts`, testé).
- `AttachmentService.deleteAllForUser` : toujours sans appelant, commentaire renvoyant à l'issue #69 (suppression du compte).
- Tests : `request_body.spec.ts`, `etag.spec.ts`, `attachment_service.spec.ts`, `attachments_api.spec.ts`, `attachments_sync.spec.ts`.
