---
description: Pull requests ouvertes en draft et passées en ready une seule fois, pour économiser les minutes de CI
---

# PR en draft d'abord

La CI ne tourne que sur les PR **non draft** et ses minutes sont facturées.

1. **Toujours ouvrir la PR en draft** : `gh pr create --draft`.
2. Travailler et pousser autant que nécessaire tant qu'elle est en draft : rien ne tourne.
3. **Passer en ready** (`gh pr ready`) seulement quand tout est prêt :
   - `pnpm lint`, `pnpm typecheck`, `pnpm test` et `pnpm test:e2e` passent en local ;
   - changelog écrit, diff relu, aucun travail restant ;
   - branche à jour avec `origin/main`, tout est poussé.
4. S'il reste des corrections après le passage en ready (CI rouge, relecture) : repasser en draft (`gh pr ready --undo`), corriger et vérifier en local, puis repasser en ready.
5. **Après le merge, ne pas relancer la CI** : la PR l'a déjà exécutée.

Ne jamais passer une PR en ready « pour voir ce que dit la CI ».
