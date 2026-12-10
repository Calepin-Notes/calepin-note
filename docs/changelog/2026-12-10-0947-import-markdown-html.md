# 2026-12-10 — Import de fichiers et dossiers Markdown ou HTML

Import prévu par SPEC §8.8 (« les sous-dossiers deviennent des carnets imbriqués »), extrait de la phase 12 et livré seul (issue #74). Tout se fait dans le navigateur : les fichiers sont lus sur l'appareil, les notes écrites dans la base locale (Dexie) avec leurs mutations, puis envoyées par la synchronisation habituelle. Aucune route ni migration serveur. Fonctionne hors ligne.

## Comportement

- **Réglages › Import** : « Choisir des fichiers » (`.md`, `.markdown`, `.html`, `.htm`, `.zip`, sélection multiple) et « Choisir un dossier » (masqué si le navigateur ne sait pas choisir un dossier). Une archive ZIP est ouverte sur place : c'est le chemin pour le mobile et pour réimporter un « Exporter tout ».
- **Carnets** : chaque sous-dossier devient un carnet, imbriqué comme les dossiers. Un carnet de même nom au même endroit est réutilisé (sans tenir compte de la casse). « Importer dans » choisit la racine (par défaut) ou un carnet existant ; les fichiers sans dossier vont dans ce carnet, ou dans le carnet par défaut à la racine.
- **Réimport** : chaque fichier crée toujours une nouvelle note (nouvel identifiant), même s'il porte l'`id` d'une note exportée : aucune note existante n'est écrasée ni ressuscitée. Carnets et étiquettes sont fusionnés par nom.
- **Markdown** : l'en-tête YAML de nos exports est relu (titre, chemin du carnet, étiquettes, statut, épinglage, dates) et le corps est restitué à l'identique. Sont aussi acceptés les scalaires simples ou entre apostrophes, les listes en ligne `[a, b]`, `tags: a, b`, et les clés `created` / `date`, `updated` / `modified`. Un bloc illisible reste dans le corps. Sans titre dans l'en-tête : le premier `# Titre` (retiré du corps), sinon le nom du fichier.
- **HTML** : converti en Markdown (titres, listes, cases à cocher, tableaux même sans ligne d'en-tête, liens, code). Titre lu dans `<title>` sinon le premier `<h1>` ; le titre répété en tête du corps est retiré. Dates lues dans `<meta name="created">` et `<meta name="modified">`, étiquettes dans `<meta name="keywords">`. Le document est analysé sans rien exécuter ni charger.
- **Dates** : celles du fichier (en-tête ou balises `meta`), sinon la date de modification du fichier, sinon maintenant. Dates illisibles ou dans le futur ignorées ; une note n'est jamais modifiée avant d'avoir été créée.
- **Images** : texte seul pour l'instant (les pièces jointes arrivent en phase 9). Les images locales (chemins relatifs, `file:`, `data:`) sont retirées, comptées, et remplacées par un commentaire invisible à l'aperçu, `<!-- image: chemin/du/fichier.png -->` (ou `inline` pour une image `data:`), pour pouvoir les rattacher plus tard sans réimporter (issue #76). Les images hébergées sur le web sont conservées.
- **Fichiers laissés de côté** : sans bruit, les fichiers système (`.DS_Store`, dossiers cachés, `__MACOSX/`, `Thumbs.db`) et les fichiers image ; avec une ligne dans le rapport, les formats non pris en charge, les fichiers de plus de 20 Mo et les fichiers illisibles.
- **Rapport** : notes, carnets et étiquettes créés, images non importées, notes trop longues coupées (5 000 000 de caractères), fichiers ignorés avec leur raison. Un échec en cours de route garde les lots déjà écrits et l'indique.
- **Volume** : lecture et écriture par lots de 200 fichiers (une transaction par lot), progression affichée ; une archive n'est pas décompressée au-delà de 500 Mo.

## Fichiers

- `shared/src/helpers/front_matter_parse.ts` : `parseFrontMatter`, `yamlUnquote` (inverse de l'écriture de `front_matter.ts`).
- `web/src/helpers/` : `import_files.ts` (types de fichiers, chemins ignorés, dossiers → carnets), `import_text.ts` (décodage UTF-8 / UTF-16 / Windows-1252, titre, retrait des images), `import_dates.ts`, `import_note.ts`, `import_plan.ts` (écritures d'un lot), `import_report.ts`.
- `web/src/import/` : `html_note.ts`, `html_to_markdown.ts`, `unzip.ts`, `importer.ts`.
- `web/src/stores/imports.ts`, `web/src/composables/useImport.ts`, `web/src/components/settings/ImportSection.vue`, `web/src/components/import/ImportReport.vue`, `web/src/locales/{fr,en}/import.json`.
- Dépendances de `web` : `turndown` 7 et `@joplin/turndown-plugin-gfm` (tableaux sans en-tête), chargées à la demande.
- Documentation : `docs/import.md`.
- Tests : Vitest pour chaque fichier ; Playwright `web/e2e/import.spec.ts` (import d'un dossier avec persistance après rechargement et synchronisation, dates conservées, réimport d'une archive exportée).

## Reporté

- Images à l'import après la phase 9 : #76.
- Glisser-déposer d'un dossier : #77.
- Gros imports dans un Web Worker : #78.
