# Import de fichiers Markdown et HTML

Importer des notes depuis des fichiers, un dossier ou une archive ZIP (SPEC §8.8). Tout se fait dans le navigateur : les fichiers sont lus sur l'appareil, les notes écrites dans la base locale, puis envoyées par la synchronisation habituelle. L'import fonctionne donc hors ligne, et aucun fichier ne part vers le serveur tel quel.

## Utilisation

Dans **Réglages › Import** :

1. « Importer dans » : la racine (par défaut) ou un carnet existant.
2. « Choisir un dossier » pour un dossier entier, ou « Choisir des fichiers » pour un ou plusieurs fichiers `.md`, `.markdown`, `.html`, `.htm` ou `.zip`. Sur un ordinateur, on peut aussi déposer fichiers, dossiers et archives dans le cadre en pointillés autour de ces boutons.
3. Un compteur suit la progression (fichiers lus, images importées), puis un rapport liste ce qui a été créé et ce qui a été laissé de côté.

Un dépôt suit les mêmes règles, les mêmes limites et donne le même rapport que les boutons ; les dossiers sont lus jusqu'au dernier sous-dossier, sauf les dossiers cachés. Un dossier déposé **seul** se comporte comme un dossier choisi : son nom ne crée pas de carnet. Déposé avec d'autres éléments, il devient un carnet, pour ne pas mélanger leurs contenus.

Le bouton « Choisir un dossier » n'apparaît que si le navigateur sait choisir un dossier. Sur un téléphone, compressez le dossier en `.zip` et utilisez « Choisir des fichiers ».

## Ce que deviennent les fichiers

| Dans les fichiers | Dans l'application |
| --- | --- |
| Sous-dossier | Carnet imbriqué. Un carnet de même nom au même endroit est réutilisé (sans tenir compte de la casse). |
| Fichier sans dossier | Note dans le carnet choisi, ou dans le carnet par défaut si l'import vise la racine. |
| Fichier `.md` | Note, corps repris tel quel. |
| Fichier `.html` | Note, contenu converti en Markdown (titres, listes, cases à cocher, tableaux, liens, code). |
| Archive `.zip` | Ouverte sur place ; ses dossiers sont traités comme ci-dessus. |
| Dossier choisi lui-même | Ignoré : seuls ses sous-dossiers deviennent des carnets. |

### Images

Une image **locale** d'une note (`![](chemin)` en Markdown, `<img src>` en HTML ou dans du Markdown) devient une pièce jointe de la note, par le même chemin qu'une image collée dans l'éditeur : redimensionnée (1600 px au plus), réencodée en WebP sans métadonnées, 1 Mo au plus, enregistrée sur l'appareil puis envoyée au serveur par la file des pièces jointes. La note contient alors la référence habituelle `![nom](attachment:<id>)` ; le texte alternatif d'origine est gardé (`![Mon chat](cat.png)`, `alt` en HTML), y compris une taille (`w:320 Mon chat`). Une image sans texte alternatif prend le nom de son fichier, comme dans l'éditeur.

| Source de l'image | Ce qui se passe |
| --- | --- |
| Chemin relatif (`photo.png`, `images/a.png`, `../commun/b.jpg`, `Mon%20image.png`) | Cherchée parmi les fichiers choisis, depuis le dossier de la note. Un chemin qui passe par un dossier (`images/a.png`) ou commence par `/` est cherché ensuite depuis chaque dossier au-dessus, jusqu'à la racine choisie : certaines applications écrivent les chemins depuis la racine du coffre. Un nom seul (`photo.png`), `./…` et `../…` désignent un seul endroit : une image du même nom dans un dossier parent n'est pas prise. Sans tenir compte de la casse ; un `?…` ou `#…` final est ignoré s'il le faut. |
| `attachment:<id>` (archive du compte faite par le serveur, export antérieur au 25 décembre 2026, note exportée seule) | Cherchée sous `attachments/<id>/` parmi les fichiers choisis, sinon parmi les images du compte (copiée pour la nouvelle note). |
| `data:` (base64 ou encodage URL) | Décodée et attachée. |
| Dossier `<titre>.assets/` du script d'export de Notes d'Apple | Cas du chemin relatif : le HTML exporté y fait déjà référence. Aucune adaptation du script. |
| `http://`, `https://`, `//…` | Conservée telle quelle, non téléchargée. |
| `file://…`, chemin absolu du disque | Introuvable : le marqueur reste et le rapport le signale. |

Les images doivent donc être **choisies avec les notes** : « Choisir un dossier », ou une archive `.zip` qui les contient. Avec « Choisir des fichiers » sur des `.md` seuls, elles sont introuvables. Une image d'une archive n'est cherchée que dans cette archive.

Une image qui ne peut pas être importée laisse à sa place un commentaire invisible à l'aperçu, `<!-- image: Tarte.assets/image-1.png alt="Une tarte" -->` (`inline` à la place du nom pour une image `data:`, pas de `alt` si l'image n'en avait pas), et figure dans le rapport avec la note concernée et la raison :

- introuvable dans les fichiers choisis ;
- pas une image, format non pris en charge (SVG, HEIC selon le navigateur), image illisible ;
- trop volumineuse (fichier de plus de 20 Mo, plus de 50 millions de pixels, impossible à ramener sous 1 Mo, ou 10 Mo avec l'offre Pro, GIF animé à redimensionner) ;
- espace des pièces jointes du compte plein (50 Mo, ou 2 Go avec l'offre Pro, compté sur l'appareil avant d'enregistrer) ;
- enregistrement impossible sur l'appareil.

L'import ne s'arrête jamais à cause d'une image : la note est créée dans tous les cas. Les images écrites dans du code (bloc ou code en ligne) ne sont pas touchées.

Hors ligne, tout fonctionne de la même façon : les images sont visibles tout de suite dans les notes et partent vers le serveur au retour du réseau, après les notes.

### Rattacher des images après coup

« Rattacher des images » sert aux notes importées sans leurs images (import fait avant cette fonction, images absentes du premier choix, espace plein à ce moment-là). Choisissez de nouveau **le même dossier ou la même archive**, avec le **même « Importer dans »** :

- chaque fichier de note est relu pour savoir où l'import l'a rangé ; les notes de même titre dans ce carnet (hors corbeille) sont retrouvées. Un fichier importé deux fois retrouve ses deux notes ;
- dans ces notes, chaque marqueur dont l'image est retrouvée est remplacé par la pièce jointe ; les autres restent ;
- aucune note n'est créée, le texte n'est pas modifié, la date de modification de la note est conservée ;
- recommencer ne change rien de plus : une note sans marqueur est laissée telle quelle.

Une note renommée ou déplacée depuis l'import est retrouvée par sa date de création (lue dans le fichier) et ses images manquantes, si elle est seule dans ce cas ; sinon ses images sont signalées « note introuvable dans le carnet choisi ». Les dates d'une archive `.zip` dont les fichiers n'en contiennent pas sont celles de l'import : une telle note doit garder son titre et son carnet. Les images `data:` sont rattachées seulement si la note a encore autant de marqueurs `inline` que le fichier a d'images intégrées.

### Titre

- Markdown : `title` de l'en-tête YAML, sinon le premier `# Titre` du fichier (alors retiré du corps), sinon le nom du fichier.
- HTML : `<title>`, sinon le premier `<h1>`, sinon le nom du fichier. Un titre répété en tête du contenu est retiré.

### En-tête YAML (Markdown)

L'en-tête écrit par « Exporter tout » est relu : `title`, `notebook` (chemin du carnet), `tags`, `status`, `pinned`, `created_at`, `updated_at`. Un export se réimporte donc avec ses étiquettes, son statut et ses dates, et le corps est restitué à l'identique. Le chemin `notebook` de l'en-tête l'emporte sur les dossiers du fichier.

Les en-têtes d'autres applications sont lus aussi : valeurs sans guillemets ou entre apostrophes, listes en ligne (`tags: [a, b]`), `tags: a, b`, et les clés `created` / `date` et `updated` / `modified`. Un en-tête qui ne peut pas être lu reste dans le corps de la note : rien n'est perdu.

### En-tête HTML

- `<meta name="created" content="…">` et `<meta name="modified" content="…">` : dates de la note (ISO 8601).
- `<meta name="keywords" content="a, b">` : étiquettes.

### Dates

Dans l'ordre : celles écrites dans le fichier, sinon la date de modification du fichier, sinon l'instant de l'import. Seules les dates au format ISO 8601 sont lues (`2024-03-05`, `2024-03-05T10:00`, `2024-03-05T10:00:00+02:00`) ; sans fuseau, l'heure est prise en UTC. Toute autre écriture (`05/03/2024`, `March 5, 2024`) et toute date dans le futur sont ignorées.

## Limites actuelles

- **Images** : le quota du compte est vérifié sur l'appareil ; si le serveur refuse malgré tout un fichier (autre appareil en train d'envoyer), l'indicateur de synchronisation le signale comme pour une image collée. Une image attend que sa note soit envoyée, aussi longtemps qu'il le faut.
- **Réimport** : chaque fichier crée toujours une nouvelle note. Importer deux fois le même dossier duplique les notes (carnets et étiquettes sont, eux, fusionnés par nom). Aucune note existante n'est modifiée ni écrasée.
- **Tailles** : un fichier de note de plus de 20 Mo est ignoré ; une archive est acceptée jusqu'à 500 Mo et n'est pas décompressée au-delà de 500 Mo (ses notes sont lues par groupes, jamais toutes en mémoire) ; une note de plus de 5 000 000 de caractères est coupée. Chaque cas est signalé dans le rapport.
- **Très gros imports** (plusieurs milliers de notes) : la lecture se fait par lots de 200 fichiers sur le fil principal, avec une pause toutes les 12 ms pour que l'application réponde pendant l'import (`web/src/helpers/pacer.ts`). Pas de Web Worker : la conversion HTML, seule étape de lecture longue, demande un DOM, et lire 5 000 notes Markdown prend moins d'une demi-seconde. L'essentiel de l'attente est l'écriture dans la base locale, qui ne bloque pas l'écran.

## Le rapport

- Notes, carnets et étiquettes créés.
- Images importées ; images non importées, avec la note et la raison ; notes trop longues coupées.
- Fichiers ignorés, avec la raison : format non pris en charge, fichier trop volumineux, fichier illisible.

Après « Rattacher des images », le rapport ne compte que les images (rattachées, non rattachées).

Ne sont pas listés, car jamais des notes : fichiers système (`.DS_Store`, dossiers cachés, `__MACOSX/`, `Thumbs.db`) et fichiers image (png, jpg, gif, webp, heic, svg, avif, bmp, ico, tiff), qui n'apparaissent que par les notes qui les montrent.

Si l'import s'arrête en cours de route, les lots déjà écrits sont conservés et le rapport l'indique avec le détail technique.

## Depuis d'autres applications

- **Calepin Notes** : « Exporter tout » (ou l'export d'un carnet en Markdown), puis importer le `.zip`. Les images sont dans l'archive (`attachments/<id>/<nom du fichier>`) et reviennent avec les notes.
- **App Notes d'Apple** : sur un Mac, le bouton « Importer depuis Notes d'Apple » ouvre un guide en trois étapes (télécharger le script, copier la commande, choisir le dossier exporté). Le bouton n'apparaît ni sur iPhone ou iPad, ni sur les autres ordinateurs. Détail du script : `docs/export-apple-notes.md`.
- **Autres** : tout export en fichiers Markdown ou HTML rangés en dossiers.

## Pour les développeurs

| Rôle | Fichier |
| --- | --- |
| Lecture de l'en-tête YAML | `shared/src/helpers/front_matter_parse.ts` |
| Types de fichiers, chemins ignorés, dossiers → carnets | `web/src/helpers/import_files.ts` |
| Décodage, titre, images remplacées par des marqueurs | `web/src/helpers/import_text.ts` |
| Images : fichier désigné par un marqueur, `data:`, remplacement des marqueurs | `web/src/helpers/import_images.ts` |
| Dates | `web/src/helpers/import_dates.ts` |
| Brouillon de note et valeurs par défaut | `web/src/helpers/import_note.ts` |
| Écritures d'un lot (carnets, étiquettes, notes), notes d'un import précédent | `web/src/helpers/import_plan.ts` |
| Rapport et découpage en lots | `web/src/helpers/import_report.ts` |
| Lecture HTML et conversion en Markdown | `web/src/import/html_note.ts`, `web/src/import/html_to_markdown.ts` |
| Archives ZIP | `web/src/import/unzip.ts` |
| Fichiers et dossiers déposés | `web/src/import/dropped_files.ts`, `web/src/composables/useImportDrop.ts`, `web/src/helpers/file_drag.ts` |
| Collecte des fichiers et lecture d'un fichier | `web/src/import/importer.ts` |
| État, écriture par transaction | `web/src/stores/imports.ts` |
| Orchestration | `web/src/composables/useImport.ts`, `web/src/composables/useImportImages.ts` (images d'une note) |
| Interface | `web/src/components/settings/ImportSection.vue`, `web/src/components/import/ImportReport.vue`, `ImportReportDetails.vue` |

Les écritures passent par le chemin habituel (`library.transact` → `tx.put`), donc chaque enregistrement a sa mutation dans la file de synchronisation. Aucune route ni migration serveur : le serveur accepte déjà les dates fournies par le client à la création.

Les images suivent le chemin de l'éditeur : `attachments.attachImage` (store) → `AttachmentLibrary.add` → Dexie (`attachments`, `attachment_blobs`) → `AttachmentUploader`. Elles sont attachées **après** l'écriture du lot de notes (la file d'envoi abandonne un fichier dont la note n'existe pas sur l'appareil), puis les marqueurs de la note stockée sont remplacés dans une seconde écriture (`imports.writeImageReferences`), ce qui n'ajoute une mutation que si la première est déjà partie (la file regroupe les écritures d'une même note). Un import interrompu entre les deux laisse des marqueurs, que « Rattacher des images » reprend. `turndown` et `@joplin/turndown-plugin-gfm` (tableaux sans ligne d'en-tête) sont chargés à la demande, comme `fflate`.

Tests : un fichier Vitest par module, et `web/e2e/import.spec.ts` (Playwright) avec les fichiers de `web/e2e/fixtures/import/`.
