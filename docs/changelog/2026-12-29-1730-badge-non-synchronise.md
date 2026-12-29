# 2026-12-29 17:30 : un badge « Non synchronisé » sur les éléments refusés

Issue #15. Un élément refusé par le serveur n'était listé que dans le panneau de l'indicateur de synchronisation. Il est maintenant marqué là où il se trouve.

- **Liste des notes** : pastille « Non synchronisé » avec une icône, sur ordinateur et sur téléphone.
- **Barre latérale** : icône à côté du nom du carnet ou du tag. Le texte est lu par les lecteurs d'écran (il entre dans le nom du carnet dans l'arbre) et s'affiche au survol.
- Le badge disparaît dès que l'élément est accepté, après une modification qui le renvoie.
- Un lien entre une note et un tag, ou un modèle, refusé reste signalé par le seul indicateur.

Fichiers créés : `web/src/components/app/NotSyncedBadge.vue` et son test, `web/e2e/not_synced_badge.spec.ts`. `isRefused()` dans `web/src/stores/sync.ts`.
