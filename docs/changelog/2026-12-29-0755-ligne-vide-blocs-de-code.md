# 2026-12-29 : plus de ligne vide en trop dans les blocs de code colorés (#384)

Un bloc de code coloré affichait une ligne numérotée vide de plus que le même bloc sans couleurs : le texte en dessous descendait d'une ligne à l'arrivée des couleurs.

- Le retour à la ligne final est retiré avant la coloration, comme pour un bloc sans couleurs : `withoutFinalNewline()` dans `web/src/helpers/code_html.ts`, utilisé aussi par `web/src/markdown/highlighter.ts`. Une vraie ligne vide en fin de bloc est gardée.
- Même effet dans l'aperçu, la page publique d'une note partagée, les exports et les extraits GitHub.
- Tests : `highlighter.spec.ts` (autant de lignes avec et sans couleurs), `web/e2e/code_colors.spec.ts` (lignes à l'écran, après rechargement).
