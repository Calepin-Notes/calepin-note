# 30/12/2026 : un carnet créé avant la fin de la première synchronisation garde sa place (issue #485)

Sur un appareil neuf, les carnets du compte n'arrivent qu'avec la première synchronisation. Un carnet créé avant se plaçait d'après les seuls carnets présents sur l'appareil, donc en premier au lieu d'en dernier, et cette place était envoyée au compte.

- **Nouveau carnet** : la fenêtre s'ouvre et se remplit tout de suite, mais « Créer » attend la fin de la première synchronisation. Un message le dit : « Chargement de vos carnets. Vous pourrez créer celui-ci juste après. » Hors ligne, il n'y a rien à attendre et la création reste possible. La modification d'un carnet n'attend jamais.
- **Magasin `sync`** : `initialSyncPending`, vrai tant que `waitForInitialSync()` attend (`web/src/stores/sync.ts`).
- **Tests** : `web/e2e/notebook_first_sync.spec.ts` (nouveau) retient la première réponse du serveur ; tests unitaires dans `sync.spec.ts` et `NotebookDialog.spec.ts`. Le test « a workspace root keeps its place among the notebooks its view hides » (`accessibility.spec.ts`), qui échouait parfois pour cette raison, n'a pas changé : il attend désormais que « Créer » soit actif.
