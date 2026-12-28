# 2026-12-28 : la page de partage garde la largeur de l'écran

- Sur `/s/:slug`, le corps de la note prend la largeur de sa colonne (`web/src/pages/shared/SharedNotePage.vue`). Il se dimensionnait sur sa ligne la plus longue.
- Au téléphone, la page ne défile plus sur le côté : un bloc de code ou un tableau large défile dans son cadre (#329).
- Le titre, la date et le texte partent du même bord gauche, quelle que soit la note (#330).
- Un titre long sans espace (une adresse, par exemple) passe à la ligne.
