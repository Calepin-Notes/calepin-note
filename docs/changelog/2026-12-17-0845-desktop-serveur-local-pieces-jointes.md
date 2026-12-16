# 2026-12-17

## Bureau : pièces jointes sur le serveur HTTP local (#198)

- Nouvelles routes du serveur local, les actions des outils MCP des pièces jointes : `GET /v1/notes/:id/attachments` (`list_attachments`, les plus anciennes d'abord, sans les supprimées ni celles que le serveur a refusées), `GET /v1/attachments/:id` (`read_attachment`, métadonnées et fichier en base64 dans `data`), `POST /v1/notes/:id/attachments` avec `filename` et `data` (`add_attachment`).
- Le fichier voyage en base64 dans le corps JSON, dans les deux sens, comme pour le serveur MCP : les fichiers sont petits (1 Mo, limite de la phase 9, vérifiée avant décodage) et le relais natif reste un simple tuyau UTF-8 (aucun changement côté Rust, la limite de 32 Mio du corps suffit).
- Ajout : type lu dans les octets (PNG, JPEG, WebP, GIF, sinon 415 `unsupported_attachment_type`), image traitée comme une image collée (redimensionnée, sans métadonnées, mise en file d'envoi), donc utilisable hors ligne ; quota du compte vérifié (413 `attachment_quota_exceeded`). Le même fichier déjà présent sur la note est rendu tel quel (200, `created: false`) au lieu d'une copie (201, `created: true`) : option `reuseSame` de `AttachmentLibrary.add`.
- Lecture : fichier pris dans le cache de l'appareil, sinon téléchargé ; 503 `attachment_unavailable` s'il n'est pas sur l'appareil et que le serveur est injoignable.
- Les helpers purs `isBase64`, `base64Length` et `detectImageMimeType` passent de `server/app/helpers/` à `shared/src/helpers/` (serveur et SPA), leurs tests de Japa à Vitest.
- Fichiers créés : `web/src/helpers/local_api_attachments.ts`, `web/src/stores/local_api_attachments.ts`, `shared/src/helpers/base64.spec.ts`, `shared/src/helpers/image_signature.spec.ts`.
