# 2026-12-25 : les images dans l'export ZIP Markdown

## Application (issue #70)

- « Exporter tout » et l'export d'un carnet en Markdown (ZIP) contiennent les images des notes, dans `attachments/<id>/<nom du fichier>`. Les liens `attachment:<id>` deviennent des chemins relatifs : les images s'affichent dans tout éditeur Markdown.
- Réimporter l'archive ramène les images avec les notes.
- Les fichiers viennent de l'appareil ; ceux qui n'y sont pas encore sont téléchargés. Hors ligne, ou si le serveur ne répond plus (30 s), l'export se termine quand même : un message dit combien d'images manquent, et leur lien reste `attachment:<id>`.
- Un exemple de lien écrit dans du code n'est pas modifié.
- Inchangés : l'export d'une seule note en `.md` (un fichier, sans image), l'export HTML (images intégrées) et les liens de l'archive du serveur.

## Serveur

- Archive complète du compte : un nom d'image très long est coupé avant son extension, qui n'est plus perdue.

## Code

- Fichiers créés : `web/src/helpers/export_attachments.ts` (liens), `web/src/export/attachment_files.ts` (lecture et téléchargement).
- `buildArchive()` rend `{ data, missingImages }`, `ZipFile.content` accepte des octets, `archiveFiles()` dans le store `attachments`. `accountArchiveAttachmentPath()` devient `archiveAttachmentPath()`, commune aux deux archives.
