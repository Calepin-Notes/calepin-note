# 2026-12-29 10:00 : l'aperçu surligne les phrases coupées par une mise en forme (#40)

L'aperçu cherchait dans chaque morceau de texte séparément. « launch party » restait introuvable dans `launch **party**`, et une ligne de code colorée, faite de plusieurs morceaux, n'était jamais surlignée en entier.

- **Phrase trouvée d'un seul tenant** : le texte d'un bloc (paragraphe, élément de liste, cellule, bloc de code…) est lu en une fois, puis la correspondance est reportée sur les morceaux. Vaut pour « Rechercher dans l'aperçu » et pour les termes de la recherche de la liste.
- **Une correspondance = une étape** : le compteur et les boutons précédent / suivant la comptent une seule fois, même quand elle traverse du gras ou un lien.
- **Jamais d'un bloc à l'autre** : deux paragraphes, deux cellules, deux étiquettes d'un diagramme ou une formule et le texte voisin ne forment pas une phrase.
- **Longues notes** : temps de recherche équivalent à celui d'avant (10 000 paragraphes et 5 000 lignes de code : environ 0,13 s) ; la note n'est lue qu'une fois pour tous les termes, et pas du tout sans recherche en cours.

Fichier créé : `web/src/helpers/preview_text.ts` (`textBlocks`, `matchRanges`) et ses tests.
