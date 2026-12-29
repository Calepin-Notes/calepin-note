# 2026-12-29 : une ligne de code très longue ne bloque plus la page (#447)

La limite de 500 ms par ligne de Shiki n'est pas tenue par toutes les grammaires : une seule ligne Markdown de 20 000 caractères dans un bloc de code occupait la page pendant près de 8 secondes.

- **Une ligne de 1 000 caractères ou plus reste sans couleurs** (`tokenizeMaxLineLength` de Shiki, `web/src/markdown/highlighter.ts`) ; les autres lignes du bloc gardent les leurs. Le texte est toujours affiché et copié en entier.
- Mesuré sur des blocs de 20 000 caractères faits de lignes juste sous cette longueur, dans seize langages : moins d'une demi-seconde au pire (Markdown).
- L'export HTML et la page d'une note partagée suivent la même règle.
