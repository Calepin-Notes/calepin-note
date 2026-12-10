# 2026-12-10

## Pièces jointes : images collées, déposées et visionneuse, côté web (#67)

- **Base locale** (Dexie v6) : trois nouvelles tables, hors de la file de mutations (`outbox`).
  - `attachments` : métadonnées (`note_id`, `filename`, `mime_type`, `size_bytes`, `sha256`) et `upload_state` (`pending`, `uploaded` ou `failed`). Index sur `note_id` et `upload_state`.
  - `attachment_blobs` : le fichier, gardé en `Blob` (créé ici, ou téléchargé à la première image affichée).
  - `attachment_deletions` : suppressions faites ici dont le `DELETE` n'est pas encore parti.
- **Synchronisation** : le tirage envoie `include_attachments=1`. Les lignes `attachments` reçues sont stockées comme `uploaded` ; une ligne supprimée retire le fichier en cache ; une pièce jointe supprimée ici et pas encore sur le serveur n'est pas ressuscitée par un tirage (`planPull`, `applyPullPage`).
- **Ajout d'une image** (`web/src/attachments/library.ts`, `web/src/helpers/image_processing.ts`) :
  - refus de ce qui n'est pas une image et du SVG ;
  - plus grand côté ramené à 1 600 px, WebP, qualité abaissée puis image réduite jusqu'à 1 Mo au plus ;
  - une image déjà petite, dans un format accepté (GIF animé compris), est gardée telle quelle ;
  - SHA-256 calculé avec WebCrypto ;
  - le fichier et ses métadonnées sont écrits dans Dexie dans une même transaction : la note affiche l'image tout de suite, même hors ligne.
- **File d'envoi** (`web/src/attachments/uploader.ts`) : `PUT /api/attachments/:id` du fichier entier, un à la fois, avec verrou Web Locks entre onglets.
  - Reprise : après une coupure, un 5xx, un 429 ou un 404 (la note n'est pas encore sur le serveur), tout le fichier est renvoyé après un délai exponentiel (2 s à 5 min), ou dès le retour du réseau. La file est lue dans Dexie : elle survit à un rechargement.
  - Refus définitif (413, 415, 409) : la pièce passe en `failed`, sans nouvel essai. Un 422 (octets abîmés) est retenté trois fois.
  - 401 ou changement de compte : la file s'arrête, les fichiers restent.
  - Suppression : fichier retiré tout de suite en local, `DELETE` envoyé dès que possible (404 compte comme réussi).
- **Éditeur** :
  - coller ou déposer des images dans CodeMirror insère `![nom](attachment:<id>)` ;
  - la commande slash `/image` ouvre le sélecteur de fichiers (sans prise en charge des pièces jointes, elle laisse `![]()` comme avant) ;
  - quand le curseur est dans une image, une barre de boutons (Petite 160 px, Moyenne 320 px, Grande 640 px, Taille d'origine) réécrit le texte alternatif (`![w:320 légende](…)`). La syntaxe `w:` et `h:` reste utilisable à la main.
  - un fichier refusé affiche un message (`AttachmentNotice`) sans bloquer les autres.
- **Aperçu** : une image `attachment:<id>` est rendue sans `src`, puis reçoit l'URL d'objet de son fichier local (téléchargé s'il manque et que le réseau est là ; sinon un cadre « Image indisponible hors ligne », rempli au retour du réseau). Les attributs `data-attachment-id` et `data-action` ne sont gardés que sur les éléments écrits par le moteur de rendu : du HTML brut ne peut pas les poser, et le schéma `attachment:` n'entre jamais dans les URL autorisées du nettoyeur.
- **Visionneuse** (`ImageViewer.vue`) : double-clic, ou Entrée / Espace sur l'image au clavier. Boîte de dialogue modale native (focus piégé, Échap, retour du focus), flèches pour passer d'une image à l'autre, texte alternatif en légende, thèmes clair et sombre. Un bouton « Supprimer l'image » (avec confirmation) retire le fichier, sur l'appareil et sur le serveur, et ses références dans la note.
- **Export** : l'export HTML (note, carnet, ZIP) incorpore les images en `data:` URI. L'export Markdown garde les références `attachment:<id>` telles quelles ; l'ajout des fichiers au ZIP reste à faire.
- **Textes** : tous les libellés en français et en anglais (`editor.image.*`, `editor.preview.openImage`, `editor.preview.imageUnavailable`).
- **Fichiers créés** : `web/src/attachments/`, `web/src/api/attachments.ts`, `web/src/stores/attachments.ts`, `web/src/helpers/{image_processing,image_markdown,sha256,data_uri,attachment_upload}.ts`, `web/src/editor/{attachments,image_size}.ts`, `web/src/markdown/image_rules.ts`, `web/src/composables/usePreviewImages.ts`, `web/src/components/preview/ImageViewer.vue`, `web/src/components/app/AttachmentNotice.vue`.
- **Tests** : Vitest pour chaque module ci-dessus (et les évolutions de l'aperçu, de l'export, de l'éditeur et du tirage) ; Playwright : `attachments.spec.ts` (collage, sélecteur, refus, tailles, visionneuse, suppression, avec rechargement) et `attachments_offline.spec.ts` (image collée hors ligne, affichée, conservée après rechargement, envoyée au retour du réseau, téléchargée par un autre appareil).
