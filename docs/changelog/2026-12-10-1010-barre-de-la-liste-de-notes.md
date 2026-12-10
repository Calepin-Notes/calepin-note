# 2026-12-10

## Barre de la liste de notes : bouton de tri, dates relatives, création en icône (#92)

- **Tri** : la liste déroulante est remplacée par un bouton compact qui affiche l'ordre courant (« Date de modification », « Date de création », « Titre »). Il ouvre un menu à choix unique, l'ordre choisi étant coché. Nouveau composant `web/src/components/notes/NoteSortMenu.vue`. Les trois critères de SPEC §8.4 sont inchangés ; pas de sens de tri.
- **Dates relatives** : chaque ligne affiche « maintenant », « il y a 3 min », « hier »… puis la date du calendrier à partir de 7 jours. La date et l'heure complètes restent en infobulle et dans l'attribut `datetime`.
  - Nouveau helper `formatRelativeDate(iso, locale, now, timeZone?)` dans `shared/src/helpers/date_format.ts` (`Intl.RelativeTimeFormat`, formatteurs mis en cache). Une date en avance sur l'horloge de l'appareil se lit « maintenant ».
  - `useDateFormat()` expose `relative(iso, now)`.
  - Nouveau composable `web/src/composables/useMinuteClock.ts` : une seule minuterie partagée par toutes les lignes, arrêtée avec la dernière.
- **Nouvelle note** : bouton en icône seule en haut à droite de la liste, avec le même nom accessible (« Nouvelle note ») et une infobulle. Zone tactile de 44 px conservée.
- **`BaseMenu`** : trois options nouvelles, montrées sur la page `/design-system`.
  - `variant="text"` : le bouton porte un texte visible (slot `trigger`), précédé du libellé pour les lecteurs d'écran ;
  - `align="left"` : menu aligné à gauche du bouton ;
  - `checked` sur les éléments : menu à choix unique (`menuitemradio`, coche sur l'élément choisi).
- **Tests** : specs Vitest des helpers, composables et composants touchés ; le parcours Playwright « statuts, épinglage, tri et duplication » change le tri par le nouveau bouton et vérifie qu'il est conservé après rechargement.
