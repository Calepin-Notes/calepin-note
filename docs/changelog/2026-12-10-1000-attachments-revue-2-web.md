# 2026-12-10

## Pièces jointes : seconde revue (web)

- **File d'envoi** : un `DELETE` refusé définitivement par le serveur (400, 403, 409) est abandonné au lieu de bloquer toute la file ; seuls le réseau et la session (401) arrêtent la passe (`web/src/attachments/uploader.ts`). L'état `attempts` d'un fichier est effacé quand il est abandonné ou marqué en échec.
- **Vie privée des images** : tout est ré-encodé (PNG avec chunk `eXIf`, WebP, JPEG, fichier au type déclaré erroné), sauf un GIF dans les limites, reconnu à ses octets (`GIF87a` / `GIF89a`) et non à son `type` déclaré (`web/src/helpers/image_processing.ts`).
- **Synchronisation** : le curseur serveur étant global et les pièces jointes n'étant renvoyées qu'avec `include_attachments`, un appareil dont le curseur précède cette option est ramené une fois à 0 (clé `attachments_backfilled` de `sync_state`, `ensureAttachmentsBackfill` dans `web/src/sync/local_store.ts`, appelée avant chaque tirage).
- **Éditeur** : la position d'un dépôt de fichier suit les modifications faites pendant la préparation des images (champ d'ancres CodeMirror, `web/src/editor/attachments.ts`).
- **Fichiers non images** : un collage, un dépôt ou une sélection sans image transmet les fichiers au store, qui affiche l'avis « n'est pas une image » ; un collage accompagné de texte reste un collage de texte normal.
- **Store** : `addImages` affiche l'avis `storage` quand la bibliothèque n'est pas démarrée.
- **Bibliothèque** : `blob()` ne télécharge pas une pièce jointe dont la ligne locale porte `deleted_at`.
- **Visionneuse** : l'infobulle d'une image manquante dit désormais « supprimée ou indisponible hors ligne » (la suppression depuis la visionneuse reste immédiate côté serveur, l'édition du corps pouvant être annulée).
- **Nettoyage** : commentaire dupliqué et doc de classe corrigés, `usePreviewImages` relâche les images qui ne sont plus dans le DOM, clés i18n inutilisées `editor.image.viewer.title` et `editor.image.viewer.unavailable` supprimées (fr et en).
- Test e2e « refuse un fichier qui n'est pas une image » : utilise un vrai `application/pdf` et vérifie le texte du message (non exécuté dans cette modification).
