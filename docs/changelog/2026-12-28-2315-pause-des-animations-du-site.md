# 2026-12-28 : pause des animations du site (#336)

- Accueil et page Agents IA : un bouton rond dans le coin de l'écran arrête toutes les animations sans fin de la page, et les relance (WCAG 2.2.2). Il reste visible tant que l'on parcourt les scènes animées.
- Sans script : une case à cocher (`#motion-paused`) lue par `:has(:checked)`, comme le sélecteur de thèmes. Au clavier, elle vient avant les scènes ; espace la coche.
- En pause, une scène montre son état final, comme avec `prefers-reduced-motion`, au lieu de se figer au milieu d'une phrase. Le choix ne dépasse pas la page.
- Avec `prefers-reduced-motion`, rien ne bouge et le bouton n'apparaît pas.
- Fichier créé : `site/src/components/MotionToggle.astro`. Un test de `global.spec.ts` échoue si une nouvelle animation sans fin échappe à la pause.
