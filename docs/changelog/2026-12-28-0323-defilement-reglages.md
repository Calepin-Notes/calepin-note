# 2026-12-28 : les réglages descendent jusqu'en bas de la fenêtre

- Corrigé : en bas de Réglages › Notes, un défilement de plus faisait glisser la fenêtre entière. L'en-tête disparaissait et une bande vide apparaissait en bas (application de bureau et web).
- Cause : la zone qui défile n'était pas positionnée. Les textes réservés aux lecteurs d'écran (`sr-only`, en position absolue) se calaient sur le document et l'allongeaient. Elle est maintenant en `relative` dans les pages Réglages, Aide et Activité (`SettingsPage.vue`, `HelpPage.vue`, `StatsPage.vue`).
- Test ajouté : `web/e2e/page_scroll.spec.ts`.
