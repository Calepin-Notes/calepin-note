# 2026-12-30 : recherche, chemin de carnet et tri par pertinence

Issue #31.

## `book:` accepte un chemin

- `book:"Travail/Projets"` (espaces autour de « / », casse et accents ignorés) ne cherche que dans ce carnet et ses sous-carnets, et distingue ainsi deux carnets de même nom. Un nom simple garde son comportement : tous les carnets de ce nom.
- Le chemin part du premier niveau. À défaut, la fin d'un chemin plus long convient (`book:Projets/2026` pour Travail > Projets > 2026).
- `book:/Projets` ne désigne que le carnet « Projets » du premier niveau.
- **Nom de carnet qui contient « / »** : rien à échapper. Il se cherche par son nom (`book:"Clients/Été"`) ou par son chemin (`book:"Maison/Clients/Été"`), car les chemins sont comparés entiers. Si un carnet « A/B » et un carnet B rangé dans A existent tous les deux, `book:A/B` cherche dans les deux.
- Vaut aussi pour la recherche du serveur HTTP local de l'application de bureau.

## Tri par pertinence, au choix

- Pendant une recherche de texte, le menu de tri propose « Pertinence » en premier. Le tri par défaut ne change pas.
- Un mot du titre pèse plus qu'un mot du contenu ; à égalité, l'ordre habituel de la liste départage. Les notes épinglées restent en tête.
- Le choix vaut pour la session : la liste reprend son ordre dès que la recherche est effacée, et ce choix n'est pas enregistré. Une recherche sans texte (`tag:`, `book:`, exclusions seules) garde l'ordre habituel.
