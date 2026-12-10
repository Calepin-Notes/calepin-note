# 2026-12-10 : pièces jointes, côté serveur (phase 9, #67)

## Routes

Toutes derrière la session, `expectedUser` et la limitation de débit (300 requêtes/min par compte, 1 200/min par adresse IP).

- `PUT /api/attachments/:id` : corps brut de l'image. En-têtes : `Content-Type` (png, jpeg, webp ou gif), `X-Attachment-Note-Id`, `X-Attachment-Filename` (encodé en URL), `X-Attachment-Sha256`. Répond 201 (créée) ou 200 (même fichier déjà stocké : c'est la reprise) avec les métadonnées `Attachment`. Erreurs : 404 note absente ou d'un autre compte, 409 `E_ATTACHMENT_CONFLICT`, 413 `E_ATTACHMENT_TOO_LARGE` / `E_ATTACHMENT_QUOTA_EXCEEDED`, 415 `E_ATTACHMENT_UNSUPPORTED_TYPE` (type ou signature des octets), 422 (en-têtes invalides ou `E_ATTACHMENT_CHECKSUM_MISMATCH`).
- `GET /api/attachments/:id` : octets, avec le `Content-Type` stocké, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-cache` + `ETag` (voir la revue 2) et `Content-Disposition: inline`. 404 si absente, supprimée ou d'un autre compte.
- `DELETE /api/attachments/:id` : 204. La ligne reçoit `deleted_at` et un nouveau `sync_seq` (les autres appareils la voient au tirage), le fichier est supprimé.
- `GET /api/sync/pull?include_attachments=1` : renvoie aussi les lignes `attachments`. Sans ce paramètre, elles sont omises. Une poussée contenant `attachments` est refusée (422).

## Comportements notables

- Fichiers sur disque : `<ATTACHMENTS_DIR>/<user_id>/<id>`, `ATTACHMENTS_DIR` valant `storage/attachments` par défaut (ignoré par git). L'image Docker de production le place sur le volume `/data/attachments`.
- Plafond de 1 Mo par fichier, 50 Mo par compte (les pièces supprimées ne comptent plus).
- Une note supprimée par une poussée supprime ses pièces jointes (lignes et fichiers). `AttachmentService.deleteAllForUser` supprime tout pour un compte ; la suppression de compte elle-même arrive en phase 13 (les lignes partent déjà par cascade).
- Ajout partagé : codes `E_ATTACHMENT_NOT_FOUND` et `E_ATTACHMENT_CONFLICT` dans `attachmentErrorCodes`.

## Fichiers

- Migration `1796784000050_create_attachments_table.ts`, modèle `Attachment`, fabrique, `AttachmentTransformer`.
- `AttachmentService`, `AttachmentStorage`, `AttachmentsController`, validateur, erreurs de domaine, helpers `image_signature`, `request_body`, `attachment_headers`.
- Routes `server/start/routes/attachments.ts`, limiteurs `attachments` et `attachments_ip`.
- Tests : functional (API, sync), integration (service, stockage), unit (helpers, transformer).
