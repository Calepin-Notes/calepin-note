---
description: Branches, commits, pull requests, changelog et hooks de pré-commit
---

# Git, commits et documentation des changements

- **Une issue = une branche = une PR** ; jamais deux sujets dans la même PR (`main` est squashée : deux sujets donnent un commit qui les mélange). Un travail sans issue (audit, convention) garde sa PR autonome.
- Branche créée depuis `origin/main`, nommée `claude/<numéro d'issue>-<slug>` quand elle est ouverte par Claude.
- Messages de commit **en anglais**, au format `type(scope): title (#issue)`.
- Corps de PR rempli depuis le modèle du dépôt s'il existe, avec `Closes #<issue>` : le mot-clé **en anglais** (`Closes` / `Fixes` / `Resolves`), sinon GitHub ne ferme pas l'issue.
- Hooks de pré-commit (formatage, lint) : ne jamais les contourner avec `--no-verify`.
- Pas de `console.log`, de secret ni de `.env` dans un commit.
- Par phase de SPEC §11 : tests verts, commit, court résumé (points de SPEC §8 couverts et restants), puis **attendre l'accord** avant la phase suivante.

## Changelog

Toute fonctionnalité ou modification notable ajoute un **nouveau fichier** `docs/changelog/YYYY-MM-DD-HHMM-<slug>.md` (un fichier par modification, `HHMM` = heure de rédaction, date en titre `#`), rédigé **en français** : routes, champs, comportements notables, fichiers créés.
