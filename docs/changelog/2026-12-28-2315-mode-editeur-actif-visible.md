# 2026-12-28 : le mode d'éditeur actif se voit (#317)

Dans l'en-tête de l'éditeur, le mode actif (éditeur, côte à côte, aperçu) ne se distinguait que par un fond à 1,13:1 de la barre et par la couleur de l'icône.

- `BaseIconButton` : un bouton enfoncé (`pressed`) porte aussi un trait coral-deep sous l'icône, à 3:1 au moins sur son fond dans les 12 thèmes. Cela vaut pour les trois modes, le mode sans distraction et l'aperçu sur téléphone.
- `aria-pressed` était déjà posé sur les trois boutons de mode : il est maintenant vérifié sur chacun.
- Aucune couleur ni jeton de thème ajouté.
- Tests : `web/e2e/editor_modes.spec.ts`.
