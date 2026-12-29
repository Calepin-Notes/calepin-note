# 2026-12-29 21:30 : un seul arrêt de tabulation par section de plugin (#436)

Les sections que les plugins ajoutent à la barre latérale avaient un arrêt de tabulation par entrée, jusqu'à 200. Elles suivent maintenant les listes de statuts et de tags (#53).

- **Un seul arrêt de tabulation par section** : la dernière entrée visitée, sinon la première. Les flèches, Début et Fin parcourent la liste et s'arrêtent aux extrémités.
- **Taper le début d'un nom** va à l'entrée correspondante, comme dans l'arbre des carnets. Cette saisie manquait aussi aux statuts et aux tags : elle est dans le composable commun `useRovingList`, donc les trois listes l'ont. Une lettre qui trouve une entrée est consommée, les autres laissent passer les raccourcis (`g a`…).
- La liste porte le titre de la section et l'aide « Haut et Bas pour parcourir » pour les lecteurs d'écran.
- Guides `docs/plugins.md` et `docs/plugins.en.md` à jour.

Test créé : `web/e2e/desktop_plugin_sidebar.spec.ts`, avec un vrai plugin chargé dans la version de bureau (`playNativeSide()` accepte des réponses de commandes natives).
