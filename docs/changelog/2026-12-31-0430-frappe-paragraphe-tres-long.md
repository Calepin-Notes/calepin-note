# 2026-12-31 : la frappe reste fluide dans un paragraphe de plusieurs milliers de lignes (#52)

**Problème** : le bloc est l'unité d'analyse incrémentale de Lezer Markdown. Dans une note faite d'un seul paragraphe de 10 000 lignes, chaque frappe relisait donc tout le texte. Avec des liens, c'était bien pire : à chaque lien fermé, Lezer reparcourt tout ce que le paragraphe contient déjà (coût quadratique). Le profil du navigateur ne montre rien d'autre de notable : ni les décorations, ni le rendu, ni l'enregistrement du brouillon.

## Comportement

- Dans l'arbre syntaxique de l'éditeur, un paragraphe de plus de 2 000 caractères est coupé en plusieurs nœuds `Paragraph`, toujours en début de ligne. Une frappe ne relit que les morceaux voisins. **Le texte de la note, l'aperçu et les exports ne changent pas.**
- La coloration est conservée. Une coupe n'est jamais placée dans une emphase, un code ou un lien à cheval sur deux ou trois lignes.
- **Limites**, dans un paragraphe de plus de 2 000 caractères seulement : une emphase, un code ou un lien étalé sur quatre lignes ou plus peut perdre sa coloration s'il tombe sur une coupe, et le code qui suit peut être mal coloré jusqu'à la coupe suivante ; un titre souligné (`===`) n'y colore que le dernier morceau. Si aucune ligne ne convient avant 16 000 caractères (la même ligne répétée, par exemple), la coupe est choisie avec moins de précautions, et sans aucune à partir de 32 000.
- Les paragraphes plus courts, les tableaux, les tâches et les blocs de code sont analysés comme avant.
- Ne sont pas coupés, et restent donc lents : un très long paragraphe dans un élément de liste (#494), ou dont toutes les lignes ressemblent au début d'un autre bloc (`2. texte`, `<balise>`) ou sont indentées de quatre espaces ou plus.
- Plugins : `syntaxTree` peut donner plusieurs `Paragraph` voisins pour un même très long paragraphe (précisé dans `docs/plugins.md` et `docs/plugins.fr.md`).

## Mesures

De la touche à l'image suivante, en moyenne, dans Chromium sur une même machine (4 cœurs), 10 000 lignes :

| Note | Avant | Après |
| - | - | - |
| Un paragraphe de texte simple, frappe au début / à la fin | 73 / 73 ms | 14 / 15 ms |
| Un paragraphe avec emphase, code et lien par ligne, au début / à la fin | 2 135 / 2 461 ms | 24 / 20 ms |
| Le même, frappe en rafale (`performance.spec.ts`) | 6 881 ms | 15 ms |
| Sections ordinaires (`performance.spec.ts`) | 14 ms | 14 ms |

## Technique

- `web/src/editor/long_paragraph.ts` : `longParagraphCuts` (extension Lezer Markdown, `endLeaf`) choisit les coupes d'après le texte seul, par un hachage de la ligne ; l'arbre est donc le même après une modification qu'à l'ouverture, et les coupes retombent vite sur les mêmes lignes après un ajout. `LongParagraphParser` permet de réutiliser aussi ce qui précède la modification : sans ligne vide, Lezer repartait du début.
- `web/src/editor/markdown_support.ts` : branche les deux sur la langue Markdown de l'éditeur.
- Tests : `long_paragraph.spec.ts` compare l'arbre à celui de l'analyse sans coupe, et l'arbre après 300 modifications pseudo-aléatoires à celui d'une analyse complète ; la non-régression compte les caractères relus par frappe, sans chronomètre. `performance.spec.ts` ajoute le paragraphe unique, avec les mêmes budgets que la note à sections (100 ms en moyenne, 400 ms au pire).
