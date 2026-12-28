# 2026-12-28 : lignes d'environ 80 caractères dans l'éditeur et l'aperçu (#306)

- Largeur de lecture « Moyenne » (celle par défaut) : environ 80 caractères par ligne, contre 100 et plus à partir de 1440 px. « Étroite » : environ 60, contre 80. « Pleine largeur » ne change pas.
- L'éditeur (JetBrains Mono) et l'aperçu (Inter) n'ont pas la même largeur de caractère : `--reading-width` est la colonne du texte (42,5rem), `--reading-prose` la largeur du texte de l'aperçu (34rem). Le code, les tableaux, les images, les formules et les diagrammes de l'aperçu gardent toute la colonne (`web/src/styles/main.css`).
- Les réglages n'offrent pas de taille de police pour l'éditeur ; les largeurs sont en `rem` et suivent celle du navigateur. Sur téléphone, le texte garde toute la largeur de l'écran.
- La page de partage et le mode présentation gardent leur propre largeur.
- Test ajouté : `web/e2e/reading_width.spec.ts` (1280, 1440, 1920 px et téléphone).
