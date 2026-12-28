# 2026-12-28 : un anneau de focus visible dans les 12 thèmes

- L'anneau de focus de l'application était un `coral` à 40 % : 1,48 à 2,46:1 selon le thème et la surface, sous le seuil de 3:1. Il est maintenant en `coral-deep` opaque : 3,56:1 au moins sur `cream`, `white`, `butter` et `selected`, dans tous les thèmes (`web/src/styles/main.css`). Aucune palette ne change.
- Même couleur pour les lignes de l'arbre des carnets, les images d'une note, les options actives des listes (palette de commandes, étiquettes, listes déroulantes, modèles), les cartes de thème, les icônes de carnet et la comparaison de versions.
- Site marketing : même anneau, et en `cream` sur le bandeau corail de fin de page, où il était presque invisible (1,00 à 1,82:1).
- La case du calendrier d'activité garde son anneau `cocoa`, déjà au-dessus du seuil.

## Tests

- `shared/src/brand.spec.ts` vérifie la couleur réellement dessinée ; `web/src/styles/main.spec.ts` et `site/src/styles/global.spec.ts` interdisent d'en employer une autre.
- `web/e2e/focus_ring.spec.ts` et `web/e2e/site.spec.ts` mesurent l'anneau affiché dans les 12 thèmes (`web/e2e/contrast.ts`).
