# 10 décembre 2026 : pièces jointes, corrections de la revue du code web

## Envoi des fichiers (`web/src/attachments/uploader.ts`)

- Une erreur sur un fichier (5xx, 429, 404, octets abîmés) ne bloque plus les suivants : chaque fichier a son compteur d'essais et sa propre attente exponentielle. Seules les erreurs réseau et de session (401) arrêtent toute la passe.
- Un 404 (note inconnue du serveur) n'est réessayé que tant que la note existe localement et n'est pas dans `sync_failures`. Note disparue : la ligne et le fichier local sont supprimés ; note refusée ou plus de `maxMissingNoteAttempts` essais : le fichier passe en `failed`.
- Course envoi / suppression : après un `PUT` réussi, si une suppression est en file pour ce fichier, le `DELETE` part tout de suite.
- Un uploader arrêté (`stop()`, changement d'utilisateur) n'écrit plus rien dans Dexie et ses attentes sont annulées.

## Traitement des images (`helpers/image_processing.ts`, `attachments/browser_codec.ts`)

- Les JPEG sont toujours ré-encodés (suppression des métadonnées EXIF / GPS) ; seuls PNG, WebP et petits GIF restent intacts.
- Un GIF trop grand ou trop lourd est refusé (`animated_too_large`, message fr/en) au lieu de perdre son animation.
- Plafond de 50 millions de pixels après décodage (`too_large`).
- Le résultat de l'encodeur doit avoir un type accepté ; le codec navigateur retombe sur JPEG quand le WebP n'est pas encodé.

## Aperçu et URL d'objet

- `useAttachmentsStore` : `retain` / `release` (compteur par aperçu monté) et `evict(ids)`. Les URL sont révoquées au démontage du dernier aperçu, à la suppression et quand une synchronisation retire un fichier (`applyPullPage`).
- La visionneuse est fermée (et retirée du DOM) avant la suppression du fichier.
- Visionneuse : `alt=""` sur l'image (la légende est le titre) et focus sur la confirmation de suppression.

## Divers

- `blobToDataUri` utilise `FileReader.readAsDataURL` ; l'export HTML dédoublonne les ids, résout en parallèle et n'exporte que les types acceptés.
- Collage dans l'éditeur : un collage avec du texte (`text/plain`, `text/html`) est laissé à CodeMirror.
- `pickImages` ajoute l'entrée au DOM le temps de la sélection, la retire toujours et se résout même si l'ouverture échoue.
- Stockage plein (Dexie `QuotaExceeded`) : message « n'a pas pu être enregistré sur cet appareil » (test ajouté).
