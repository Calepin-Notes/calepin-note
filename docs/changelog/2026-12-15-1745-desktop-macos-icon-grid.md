# 2026-12-15

## Application de bureau : icône macOS à la bonne taille (#181)

- **Icône trop grosse dans le Dock** : `icon.icns` était généré depuis la tuile pleine page du kit, alors que macOS attend une tuile de 824 px centrée sur un canevas transparent de 1024 px. L'icône est maintenant construite depuis la même tuile, inchangée, placée sur cette grille ; les autres plateformes gardent la tuile pleine page.
- **Script** : `pnpm --filter desktop icons` lance `desktop/scripts/icons.mjs`, qui génère les icônes, supprime les sorties Android, iOS et Windows Store inutiles, puis produit `icon.icns` via `desktop/scripts/icon_grid.mjs` (helper pur, testé dans `icon_grid.test.mjs`).
