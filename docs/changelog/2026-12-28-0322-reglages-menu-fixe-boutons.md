# 2026-12-28 : menu des réglages fixe et boutons plus lisibles

- Réglages : sur ordinateur, le menu des onglets reste visible pendant le défilement (`SettingsTabNav.vue`). Sur téléphone, il reste une rangée en haut de la page.
- Alertes du haut de page (adresse e-mail à confirmer, problème de synchronisation) : un espace les sépare du contenu en dessous, sans rien réserver quand il n’y en a pas (`HomePage.vue`).
- Tous les boutons actifs affichent le curseur en main (règle unique dans `web/src/styles/main.css`) ; les boutons désactivés gardent leur curseur.
- Boutons secondaires (fond blanc) : leur bordure passe de `outline` à `cocoa-soft` à 75 %. Elle atteint 3:1 dans les douze thèmes, contre 1,2:1 en Nord clair, où le fond du bouton a la couleur de la page. Même bordure pour le déclencheur texte des menus et les filtres de la galerie de modèles.
- `docs/brand-brief.md` décrit la nouvelle bordure ; `shared/src/brand.spec.ts` en vérifie le contraste dans chaque thème.
