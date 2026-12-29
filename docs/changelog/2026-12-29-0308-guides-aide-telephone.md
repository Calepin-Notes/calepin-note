# 2026-12-29 : les guides de la page Aide tiennent sur un téléphone (#374)

- Sur `/help`, le texte d'un guide prend la largeur de sa carte. À 390 px, il mesurait environ 635 px et la fin des lignes était coupée.
- Un tableau plus large que l'écran défile sur place.
- Un bloc de code aux lignes trop longues défile aussi sur place, et s'atteint au clavier (`tabindex`).
- Composant : `HelpGuide.vue`. Test : `web/e2e/help_guide.spec.ts`.
