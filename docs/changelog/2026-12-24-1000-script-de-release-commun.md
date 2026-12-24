# 2026-12-24 : script de release commun à plusieurs dépôts

`pnpm release` utilise maintenant le même script que d'autres projets.

- `patch`, `minor`, `major` et un numéro précis ne changent pas ; `fix` et `feat` sont acceptés aussi. Nouvelles options `--commit <ref>` et `--dry-run`.
- Une version sans aucun commit depuis la précédente est refusée. Le script montre un aperçu des notes avant de demander confirmation.
- Les notes de la release GitHub viennent de `scripts/release_notes.mjs` : commits classés par type (nouveautés, corrections, technique) et entrées du changelog, depuis la dernière release publiée. Le job `release` du workflow récupère pour cela l'historique git.
- Les réglages propres au dépôt, dont le contrôle des mentions légales (`--skip-legal-check`), passent dans `scripts/release_config.mjs`. `release.mjs` et `release_notes.mjs` sont à garder identiques d'un dépôt à l'autre.
- Tests : `scripts/release.test.mjs` (dont des releases complètes dans des dépôts jetables) et `scripts/release_notes.test.mjs`.
