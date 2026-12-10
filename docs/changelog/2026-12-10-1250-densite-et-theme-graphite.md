# 2026-12-10

## Densité reprise d'Inkdrop et thème de couleurs Graphite (#61)

- **SPEC et brief amendés** : SPEC §8 autorise deux exceptions à la règle « ne rien copier d'Inkdrop ». La densité de l'interface suit celle d'Inkdrop, et un thème de couleurs optionnel, Graphite, reprend les valeurs de couleur du thème par défaut d'Inkdrop. SPEC §8.9, §8 bis et `docs/brand-brief.md` décrivent la nouvelle densité et le jeton `selected`.
- **Densité** : texte d'interface de 14 px sur des lignes de 20 px (posé sur `body` : le `rem` reste à 16 px) (`--text-ui`, `--leading-ui`, utilitaire `text-ui`), rayons de 7 px pour les contrôles et de 12 px pour les grands blocs, bordures de 1 px partout. Sur écran tactile (`pointer-coarse:`), les zones tactiles gardent 44 px ; à la souris, boutons et lignes font 28 px.
- **Mise en page** : les trois colonnes sont accolées, sans carte arrondie ni marge entre elles. Elles sont séparées par un filet de 1 px, qui sert aussi de poignée de redimensionnement (`ColumnResizer`).
- **Liste de notes** : chaque note est une ligne pleine largeur avec un filet inférieur. Elle affiche le chemin du carnet, le titre en gras, puis la date en `coral-deep`, le statut et les tags. La note ouverte a un fond `selected`. Sur la ligne sélectionnée ou survolée, la date passe en `cocoa-soft` : `coral-deep` n'y atteint pas 4,5:1 dans Calepin clair.
- **Barre latérale** : lignes compactes, élément actif sur fond `selected`, compteurs et titres de section atténués.
- **Composants de base** : boutons à 7 px de rayon (plus de pilule), champs, menus et fenêtres resserrés. Les menus flottants ont une ombre légère (`--shadow-float`). Barres de défilement fines et contour de focus translucide.
- **Jeton `selected`** : fond de la ligne sélectionnée. Calepin clair : `outline` ; Calepin sombre : #4A3B22.
- **Thème Graphite** (clair et sombre) : gris neutres et accent bleu (`graphiteLightColors`, `graphiteDarkColors` dans `shared/src/brand.ts`).
  - Valeurs issues de la palette Tailwind CSS (licence MIT), telles qu'Inkdrop les utilise ; aucun fichier d'Inkdrop n'est copié.
  - Deux écarts pour garder le texte atténué à 4,5:1 : la sélection est un cran plus claire qu'Inkdrop (slate-200 au lieu de slate-300, slate-800 en sombre), et `coral-deep` est blue-700.
- **Choix du thème** :
  - réglage « Thème de couleurs » (Calepin / Graphite) dans Réglages > Apparence, au-dessus de « Clair ou sombre » ;
  - choix gardé sur l'appareil (`appearance.palette` dans localStorage) ;
  - nouvelle commande de palette « Basculer entre les thèmes de couleurs Calepin et Graphite » (`app.toggleThemeFamily`).
- **Noms de thème** : `light`, `dark`, `graphite-light` et `graphite-dark` (attribut `data-theme`). Les nouveaux helpers `isDarkTheme`, `themeOf` et `themeFamilyOf` sont utilisés par le logo, les diagrammes Mermaid, la coloration Shiki et la variante Tailwind `dark:`.
- **Tests** :
  - contrastes vérifiés pour les quatre thèmes, y compris sur `selected` ;
  - e2e : choix de Graphite et persistance après rechargement ;
  - axe sur les quatre thèmes ;
  - cibles de 44 px en tactile et lignes compactes à la souris.
