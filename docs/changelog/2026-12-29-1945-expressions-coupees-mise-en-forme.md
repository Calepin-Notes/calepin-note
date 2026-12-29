# 2026-12-29 19:45 : la recherche trouve une expression coupée par la mise en forme

Issue #422. Dans la liste des notes, `"launch party"` ne trouvait pas une note qui contient `launch **party**` ou `[launch](https://example.com) party`, alors que l'aperçu y marquait l'expression.

- Une expression entre guillemets est cherchée dans le contenu tel qu'il est écrit, puis tel qu'il se lit : sans gras, italique, texte barré, code en ligne, liens, images ni barres d'échappement. `"launch **party"` fonctionne donc toujours.
- L'extrait sous le titre montre alors le texte sans mise en forme, avec l'expression surlignée en entier.
- `-"launch party"` exclut aussi ces notes. La recherche de l'API locale de l'application de bureau suit la même règle.
- Le texte sans mise en forme est préparé à la première recherche d'une expression, puis gardé en mémoire jusqu'à la modification de la note.
- Le contenu des blocs de code reste lu tel quel. La recherche du serveur (outil MCP) ne change pas.

Fichiers créés : `web/src/helpers/plain_markdown.ts` et son test.
