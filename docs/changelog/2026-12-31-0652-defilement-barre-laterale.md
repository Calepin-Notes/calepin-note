# 2026-12-31 : la barre latérale défile sans entraîner la fenêtre

- Corrigé : quand la barre latérale est plus haute que la fenêtre, la fenêtre entière pouvait défiler. Le haut des colonnes disparaissait et une bande vide apparaissait en bas (application de bureau et web).
- Cause : la même que pour les réglages (2026-12-28). La zone qui défile n'était pas positionnée, et ses textes réservés aux lecteurs d'écran (`sr-only`, en position absolue) allongeaient le document. Elle est maintenant en `relative` (`AppSidebar.vue`).
- Test ajouté : `web/e2e/page_scroll.spec.ts`.
