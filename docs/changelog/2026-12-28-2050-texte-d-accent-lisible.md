# 2026-12-28 : texte d'accent lisible sur toutes les surfaces

- `coral-deep` n'atteint 4,5:1 que sur `cream` et `white`. Ailleurs, le texte d'accent passe en `cocoa`, souligné ou en gras. Aucune palette ne change, le corail de Calepin non plus.
- Notes : liens dans un texte surligné, un en-tête de tableau, du code en ligne ou une alerte (3,22 à 4,49:1 avant dans les thèmes en échec). Même règle dans les notes exportées en HTML et pour les mots trouvés par la recherche (éditeur et aperçu).
- Menus : l'action de suppression reste en `coral-deep` au repos et passe en `cocoa` sur la ligne active. Palette de commandes et listes filtrables : même chose pour les lettres trouvées.
- Bandeau de mise à jour : le message d'échec est en `cocoa`, demi-gras.
- Alertes Note, Astuce, Important et Avertissement : la barre de gauche mélange la teinte et `cocoa` à parts égales, 3:1 au moins sur la page (1,21 à 2,40:1 avant), dans l'aperçu et l'éditeur.

## Tests

- `web/e2e/accent_text.spec.ts` : axe mesure les contrastes affichés dans les 12 thèmes, sur une note qui contient toutes ces surfaces, un menu et la palette.
- `shared/src/brand.spec.ts` : `cocoa` sur les surlignages et les alertes, barre des alertes.
