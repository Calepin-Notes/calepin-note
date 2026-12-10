# Import de fichiers Markdown et HTML

Importer des notes depuis des fichiers, un dossier ou une archive ZIP (SPEC §8.8). Tout se fait dans le navigateur : les fichiers sont lus sur l'appareil, les notes écrites dans la base locale, puis envoyées par la synchronisation habituelle. L'import fonctionne donc hors ligne, et aucun fichier ne part vers le serveur tel quel.

## Utilisation

Dans **Réglages › Import** :

1. « Importer dans » : la racine (par défaut) ou un carnet existant.
2. « Choisir un dossier » pour un dossier entier, ou « Choisir des fichiers » pour un ou plusieurs fichiers `.md`, `.markdown`, `.html`, `.htm` ou `.zip`.
3. Un compteur suit la progression, puis un rapport liste ce qui a été créé et ce qui a été laissé de côté.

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

- **Images** : texte seul pour l'instant. Une image locale (chemin relatif, `file:`, `data:`) est retirée et remplacée par un commentaire invisible à l'aperçu, par exemple `<!-- image: Tarte.assets/image-1.png -->`. Ces marqueurs serviront à rattacher les images quand les pièces jointes existeront (phase 9, issue #76) : gardez vos fichiers d'origine. Les images hébergées sur le web sont conservées.
- **Réimport** : chaque fichier crée toujours une nouvelle note. Importer deux fois le même dossier duplique les notes (carnets et étiquettes sont, eux, fusionnés par nom). Aucune note existante n'est modifiée ni écrasée.
- **Tailles** : un fichier de note de plus de 20 Mo est ignoré ; une archive est acceptée jusqu'à 500 Mo et n'est pas décompressée au-delà de 500 Mo (ses notes sont lues par groupes, jamais toutes en mémoire) ; une note de plus de 5 000 000 de caractères est coupée. Chaque cas est signalé dans le rapport.
- **Glisser-déposer** d'un dossier : pas encore (issue #77).
- **Très gros imports** (plusieurs milliers de notes) : la lecture se fait par lots de 200 fichiers sur le fil principal, et la synchronisation qui suit envoie beaucoup de lots (issue #78).

## Le rapport

- Notes, carnets et étiquettes créés.
- Images non importées, notes trop longues coupées.
- Fichiers ignorés, avec la raison : format non pris en charge, fichier trop volumineux, fichier illisible.

Ne sont pas listés, car jamais des notes : fichiers système (`.DS_Store`, dossiers cachés, `__MACOSX/`, `Thumbs.db`) et fichiers image.

Si l'import s'arrête en cours de route, les lots déjà écrits sont conservés et le rapport l'indique avec le détail technique.

## Depuis d'autres applications

- **Calepin Notes** : « Exporter tout » (ou l'export d'un carnet en Markdown), puis importer le `.zip`.
- **App Notes d'Apple** : sur un Mac, le bouton « Importer depuis Notes d'Apple » ouvre un guide en trois étapes (télécharger le script, copier la commande, choisir le dossier exporté). Le bouton n'apparaît ni sur iPhone ou iPad, ni sur les autres ordinateurs. Détail du script : `docs/export-apple-notes.md`.
- **Autres** : tout export en fichiers Markdown ou HTML rangés en dossiers.

## Pour les développeurs

| Rôle | Fichier |
| --- | --- |
| Lecture de l'en-tête YAML | `shared/src/helpers/front_matter_parse.ts` |
| Types de fichiers, chemins ignorés, dossiers → carnets | `web/src/helpers/import_files.ts` |
| Décodage, titre, retrait des images | `web/src/helpers/import_text.ts` |
| Dates | `web/src/helpers/import_dates.ts` |
| Brouillon de note et valeurs par défaut | `web/src/helpers/import_note.ts` |
| Écritures d'un lot (carnets, étiquettes, notes) | `web/src/helpers/import_plan.ts` |
| Rapport et découpage en lots | `web/src/helpers/import_report.ts` |
| Lecture HTML et conversion en Markdown | `web/src/import/html_note.ts`, `web/src/import/html_to_markdown.ts` |
| Archives ZIP | `web/src/import/unzip.ts` |
| Collecte des fichiers et lecture d'un fichier | `web/src/import/importer.ts` |
| État, écriture par transaction | `web/src/stores/imports.ts` |
| Orchestration | `web/src/composables/useImport.ts` |
| Interface | `web/src/components/settings/ImportSection.vue`, `web/src/components/import/ImportReport.vue` |

Les écritures passent par le chemin habituel (`library.transact` → `tx.put`), donc chaque enregistrement a sa mutation dans la file de synchronisation. Aucune route ni migration serveur : le serveur accepte déjà les dates fournies par le client à la création. `turndown` et `@joplin/turndown-plugin-gfm` (tableaux sans ligne d'en-tête) sont chargés à la demande, comme `fflate`.

Tests : un fichier Vitest par module, et `web/e2e/import.spec.ts` (Playwright) avec les fichiers de `web/e2e/fixtures/import/`.
