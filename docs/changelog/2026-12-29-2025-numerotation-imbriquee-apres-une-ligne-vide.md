# 2026-12-29 : numérotation d'une liste imbriquée après une ligne vide (#446)

Dans l'éditeur, une ligne vide entre deux éléments d'une liste numérotée imbriquée faisait oublier le compte : l'élément suivant gardait le numéro tapé, alors que l'aperçu continuait la liste.

- Une ligne vide ne ferme plus aucune liste (`web/src/helpers/ordered_list.ts`) ; c'est le retrait de la ligne suivante qui décide, comme dans l'aperçu.
- Un élément moins indenté, ou du texte de l'élément parent, ferme toujours la liste imbriquée.
