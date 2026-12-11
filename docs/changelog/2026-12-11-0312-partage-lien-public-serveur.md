# 2026-12-11 : partage d'une note par lien public, côté serveur (SPEC §8.8, #140)

## Routes

Propriétaire (session uniquement, `expectedUser`, limiteurs de l'historique : 60 requêtes/min par compte, 300/min par adresse IP) :

- `POST /api/notes/:id/share` : 201 `{ share }` quand le lien est créé, 200 `{ share }` avec le lien existant si la note est déjà partagée (idempotent). Aucun corps n'est lu : l'identifiant, le propriétaire et le slug viennent du serveur.
- `DELETE /api/notes/:id/share` : 204, aussi quand il n'y a rien à révoquer.
- Note absente, d'un autre compte ou supprimée : 404 `E_NOTE_NOT_FOUND`. Une note dans la corbeille ne peut pas être partagée (404), mais son lien peut être révoqué. Sans session : 401 (un jeton MCP est refusé). Sans l'en-tête d'utilisateur attendu : 409.

Publiques (sans compte, limitées par adresse IP : 120 requêtes/min pour la note, 600/min pour les images) :

- `GET /api/shared/:slug` : `{ note: { title, body, updated_at } }`, l'état courant de la note, rien d'autre.
- `GET /api/shared/:slug/attachments/:id` : octets d'une pièce jointe vivante de la note partagée, avec les mêmes en-têtes que le téléchargement privé (`Content-Type` stocké, `nosniff`, `Content-Disposition: inline`, CSP `sandbox`, `ETag`).
- Tout le reste : le même 404 `E_SHARED_NOTE_NOT_FOUND` (slug mal formé ou inconnu, lien révoqué, note dans la corbeille ou supprimée, compte supprimé, pièce jointe d'une autre note ou d'un autre compte, identifiant mal formé).
- `GET /api/sync/pull?include_shares=1` : renvoie aussi les lignes `shared_notes` du compte. Une poussée contenant `shared_notes` est refusée (422).

## Champs

Table `shared_notes` : `id` (UUID v7 créé par le serveur), `user_id`, `note_id` (cascade), `public_slug` (unique, 22 caractères base64url, contrainte `CHECK`), `revoked_at`, `revision`, `sync_seq`, `created_at`, `updated_at`, `deleted_at`. Index unique partiel : un seul lien non révoqué par note.

## Comportements notables

- La révocation pose `revoked_at`, incrémente `revision` et prend un nouveau `sync_seq`. Un nouveau partage crée une nouvelle ligne avec un nouveau slug : un ancien lien ne revit jamais.
- Une note mise à la corbeille n'est plus lisible par son lien ; elle le redevient une fois restaurée.
- Création et révocation envoient le signal temps réel `changed` (avec l'`origin` de l'onglet), pour que les autres appareils tirent.
- Réponses publiques, erreurs et refus de débit compris : `X-Robots-Tag: noindex, nofollow` et `Cache-Control: private, no-store`. Images : `Cache-Control: private, no-cache` + `ETag`, donc revalidées à chaque usage et coupées dès la révocation. La page `/s/<slug>` servie par le repli SPA porte aussi `X-Robots-Tag`.
- Portée propriétaire : la seule lecture qui ne connaît pas le propriétaire d'avance est `SharedSlugResolver.resolve`, qui ne renvoie que trois identifiants (lien, propriétaire, note) pour un lien vivant d'un compte vivant. La note et les pièces jointes sont ensuite lues par `OwnedRepository` avec ce propriétaire.
- Message d'erreur `E_SHARED_NOTE_NOT_FOUND` en français et en anglais.
- Données de démonstration : chaque compte a une note partagée et un lien révoqué.

## Fichiers

- Migration `1796936400010_create_shared_notes_table.ts`, modèle `SharedNote`, fabrique `SharedNoteFactory`, règle `shared_notes` dans `schema_rules.ts`.
- `NoteShareService`, `PublicShareService`, `SharedSlugResolver`, `NoteSharesController`, `PublicSharesController`, `SharedNoteTransformer`, `PublicSharedNoteTransformer`, `SharedNoteNotFoundError`, middleware `publicShareHeaders`.
- Helpers `public_slug`, `uuid`, `attachment_response` (en-têtes de téléchargement partagés avec `GET /api/attachments/:id`) ; `AttachmentService.readOfOwner`.
- Routes `server/start/routes/shares.ts`, limiteurs `public_share_ip` et `public_share_attachments_ip`.
- Synchronisation : `shared_notes` dans le registre des entités tirées, drapeau `include_shares`.
- Tests : functional (`tests/functional/shares/`), integration (`tests/integration/shares/`), unit (helpers, transformers).
