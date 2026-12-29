# 2026-12-29 12:30 : badge, champ de recherche et cartes de choix (#303)

- **`BaseBadge`** : une seule pastille (tons neutre, `surface`, `success`, `warning`, `plain`). Remplace neuf copies : conflit, statut, partagé, tag, non lu par un agent, agents connectés, « Ajouté » (sélecteur et galerie de modèles), état du stockage. L'état du stockage passe en vert quand il est accordé, en jaune sinon.
- **`BaseSearchField`** : loupe, texte, bouton pour effacer, puis ce que l'écran ajoute. Remplace les champs de la liste de notes, de la palette, du sélecteur et de la galerie de modèles, et de la recherche dans l'aperçu. Texte de 16 px partout sur écran tactile (pas de zoom de Safari).
- **`BaseChoiceCard`** (structures et thèmes de modèles de l'assistant) et **`BaseChoiceTile`** (thèmes de l'app, icônes de carnet) : une seule façon de montrer un choix.
- Catalogue `/design-system` et brief §6 à jour. Tests : une spec par composant, `web/e2e/base_controls.spec.ts` (contraste des badges dans les 12 thèmes, focus du champ, flèches entre les icônes).
