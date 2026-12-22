# 2026-12-22

## Téléphone : la barre au-dessus du clavier montre qu'elle continue (#60)

- Le bord de la barre d'édition s'estompe du côté où il reste des boutons, et redevient net en fin de défilement. Tous les boutons restent accessibles au clavier et au lecteur d'écran.
- Même effet sur les onglets des réglages.
- Fichiers créés : `useScrollEdges.ts`, `helpers/scroll_edges.ts`.
- Tests : Vitest et Playwright `e2e/mobile.spec.ts`.
