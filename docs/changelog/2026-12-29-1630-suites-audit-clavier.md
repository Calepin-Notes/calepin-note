# 2026-12-29 16:30 : suites de l'audit clavier (#53)

Au clavier, la barre latérale demandait un arrêt de tabulation par statut et par tag, l'arbre des carnets ne se parcourait que ligne à ligne, et un diagramme Mermaid ne se déplaçait qu'à la souris.

- **Statuts et tags** : chaque liste est un seul arrêt de tabulation. Les flèches, Origine et Fin passent d'une ligne à l'autre ; Tab va ensuite au menu de la ligne, puis sort de la liste.
- **Arbre des carnets** : taper le début d'un nom va au carnet suivant qui commence ainsi (sans tenir compte des accents ni de la casse), `*` déplie tous les carnets du même niveau. Une lettre qui trouve un carnet n'ouvre pas le raccourci global du même nom (`g a`, `g t`) ; sinon le raccourci reste actif.
- **Flèches aux extrémités** : les listes et les arbres s'arrêtent à la première et à la dernière ligne (liste de notes et plan de la note bouclaient, l'arbre non). Les menus, barres d'outils et listes de suggestions continuent de boucler.
- **Diagrammes** : dans l'aperçu, la présentation et la note partagée, un diagramme se rejoint avec Tab. Flèches pour le déplacer, `+` et `-` pour zoomer, `0` pour revenir à la taille de départ. Un diagramme seulement cliqué laisse les flèches au défilement et aux diapositives. L'export HTML ne porte pas ces attributs.
- **Contrastes « incomplete » d'axe** : mesurés à la main dans les 12 thèmes, tous à 5,39:1 au moins ; aucune couleur ne change.

Fichiers créés : `web/src/helpers/type_ahead.ts`, `web/src/composables/useTypeAhead.ts`, `web/src/composables/useRovingList.ts`, leurs tests, `web/e2e/keyboard_lists.spec.ts`.
