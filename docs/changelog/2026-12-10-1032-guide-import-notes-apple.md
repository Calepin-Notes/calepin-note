# 2026-12-10 : guide d'import depuis Notes d'Apple, sur Mac

Issue #90. Dépend de l'import Markdown/HTML (#74) et du script d'export (#75).

## Comportement

- **Réglages › Import** affiche un bouton « Importer depuis Notes d'Apple » quand l'appareil est un Mac. Il n'apparaît pas sur iPhone, sur iPad (même en « version pour ordinateur ») ni sur les autres systèmes.
- Le bouton ouvre un guide en trois étapes :
  1. télécharger `export-apple-notes.js` (le fichier `scripts/export-apple-notes.js` du dépôt, embarqué dans l'application, donc disponible hors ligne) ;
  2. copier la commande `osascript -l JavaScript ~/Downloads/export-apple-notes.js ~/Desktop/notes-export` ;
  3. choisir le dossier exporté, ce qui lance l'import habituel.
- L'application ne lance pas le script : un navigateur n'a accès ni à l'app Notes ni au Terminal.
- L'import reste générique : aucun traitement propre à Apple n'est ajouté.

## SPEC

SPEC §8.8 précise que, sur un Mac, la section d'import propose ce guide. L'importeur dédié reste reporté (§8.10 bis).

## Fichiers

- `web/src/helpers/key_display.ts` : `isMacComputer(navigator)`.
- `web/src/import/apple_notes_script.ts` : nom du script, commande, téléchargement.
- `web/src/components/import/AppleNotesGuide.vue` : le guide.
- `web/src/components/settings/ImportSection.vue` : le bouton.
- `web/src/locales/{fr,en}/import.json` : clés `import.appleNotes.*`.
- Tests : specs Vitest miroirs, `web/e2e/import.spec.ts` (bouton absent hors Mac, parcours complet sur Mac).
