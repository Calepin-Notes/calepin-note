# 31/12/2026 : convertir une liste en un autre type (issue #512)

Une liste devient à cocher, à puces, numérotée ou du texte simple, sous-listes comprises.

- **Aperçu** : un bouton « Convertir la liste » sur chaque liste (au survol ou au focus, toujours visible au toucher) ouvre un menu des quatre types. Une notice « Liste convertie » permet d'annuler pendant 8 secondes, tant que le texte de la note n'a pas changé. Le bouton est absent en lecture seule, dans les modèles, les exports et les pages partagées.
- **Éditeur** : sans sélection, « Liste à puces », « Liste numérotée » et « Liste à cocher » convertissent toute la liste autour du curseur, et non plus sa seule ligne. Avec une sélection, seulement ses lignes. Si tout a déjà ce type, le marqueur est retiré.
- **Palette et raccourcis** : `format.bullet`, `format.ordered` et `format.task`, sans touche par défaut.
- **Corrigé** : une sélection mêlant puces et tâches prend un seul type au lieu de s'inverser ligne par ligne, et les lignes vides ne reçoivent plus de marqueur.
- Une tâche cochée le reste dans une liste à cocher ; vers un autre type, sa coche est perdue. Une commande slash ne change toujours que sa ligne.
- Le contenu imbriqué est décalé quand la largeur du marqueur change (`- ` vers `1. `), pour rester dans son élément.
- Une citation ou une liste citée dans un élément y reste, avec ses propres numéros. Un élément qui commence par un bloc (code, titre, citation, liste) ne reçoit pas de case : elle casserait ce bloc.
- Fichiers : `web/src/helpers/list_conversion.ts`, `web/src/markdown/lists.ts`, `web/src/markdown/list_rules.ts`, `web/src/components/preview/ListConvertMenu.vue`.
