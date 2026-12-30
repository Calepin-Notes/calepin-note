# 2026-12-30

## Tâches cochées : une horloge de serveur qui recule n'en fait plus perdre (#463)

- **Curseur de `GET /api/stats/task-checks`** : sur la dernière page, `next_since` est placé 5 minutes avant la dernière révision lue. Une révision datée un peu trop tôt (horloge remise à l'heure, instance du serveur en retard sur une autre) est donc relue et comptée à la visite suivante.
- **Pagination inchangée** : tant que `has_more` est vrai, le curseur reste l'instant exact de la dernière révision, donc les pages avancent toujours.
- **Pas de doublon** : l'appareil range les coches par identifiant, et chaque révision est maintenant comparée à la précédente par son numéro (`revision`) et non par sa date.
- **Limite** : un recul de plus de 5 minutes peut encore faire manquer des coches dans les statistiques. Aucune note n'est touchée.

Aucun changement de schéma ni de format de réponse. Constante : `clockMargin` dans `server/app/helpers/task_checks.ts` (remplace `futureSinceMargin`).
