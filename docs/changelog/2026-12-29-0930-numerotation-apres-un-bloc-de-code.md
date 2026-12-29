# 2026-12-29 09:30 : numérotation des listes après un bloc de code (#125)

Une liste ordonnée placée après un bloc de code pouvait garder de mauvais numéros quand le code contenait lui-même une clôture : une ligne `~~~` dans un bloc `` ````` `` était prise pour la fin du bloc, et la suite de la note pour du code.

- **Fin d'un bloc de code** : seule une clôture du même caractère, au moins aussi longue, ferme le bloc. C'est la règle déjà suivie par les tâches et les statistiques (`fencedLines`, dans `shared/src/helpers/task_checks.ts`).
- **Ligne vide dans le code d'un élément** : elle ne coupe plus la liste en cours, qui continue sa numérotation après le bloc.
- `isFenceLine`, qui basculait à chaque clôture sans regarder laquelle, disparaît : plus rien ne s'en sert.

Fichier modifié : `web/src/helpers/ordered_list.ts`.
