# 2026-12-29 : une ligne de code très longue ne bloque plus la page (#447)

La limite de 500 ms par ligne de Shiki n'est pas tenue par toutes les grammaires : une seule ligne Markdown de 20 000 caractères dans un bloc de code occupait la page pendant près de 8 secondes.

- **Une ligne de 1 000 caractères ou plus reste sans couleurs** (`tokenizeMaxLineLength` de Shiki, `web/src/markdown/highlighter.ts`) ; les autres lignes du bloc gardent les leurs. Le texte est toujours affiché et copié en entier.
- Mesuré : la ligne Markdown de 20 000 caractères passe de 8 secondes à moins de 10 ms.
- Reste hors de ce correctif : un bloc entier de lignes plus courtes faites d'un seul signe répété (`[[[[…`) peut encore prendre de 1 à 2 secondes dans certains langages (Ruby, PHP).
- L'export HTML et la page d'une note partagée suivent la même règle.
