# 2026-12-10 — Script d'export de l'app Notes d'Apple (macOS)

L'importeur Apple Notes dédié reste reporté (SPEC §8.10 bis), mais l'import générique de fichiers HTML (issue #74) lit un export de Notes. Ce script le produit (issue #75).

- `scripts/export-apple-notes.js` (JavaScript for Automation, sans dépendance) : `osascript -l JavaScript scripts/export-apple-notes.js <dossier> [--skip <nom de dossier>]`.
- Un dossier par dossier de Notes (imbrication conservée, un niveau par compte s'il y en a plusieurs), un fichier `.html` par note avec `<title>`, `<meta name="created">` et `<meta name="modified">` ; la date du fichier est celle de la note.
- Images intégrées enregistrées dans `<note>.assets/` et référencées par la note, pour pouvoir les importer après la phase 9 sans refaire l'export (issue #76).
- Laissés de côté et signalés à la fin : « Suppressions récentes », notes verrouillées, autres pièces jointes (comptées), notes illisibles.
- `scripts/export-apple-notes.test.mjs` : fonctions pures testées avec `node --test` (déjà lancé par `pnpm test`), dont le document produit comparé à `scripts/fixtures/apple-note.html`.
- `docs/export-apple-notes.md` : utilisation, autorisation « Automatisation » de macOS, limites. Lien dans le README.

Limite : les appels à l'app Notes ne s'exécutent que sur un Mac ; ils ne sont pas couverts par la CI et se valident à la main.
