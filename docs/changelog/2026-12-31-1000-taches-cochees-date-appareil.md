# 31/12/2026 : tâches cochées datées par l'appareil (issue #119)

Les statistiques d'activité comptaient les tâches le jour de la synchronisation. Elles comptent maintenant le jour où la tâche est cochée sur l'appareil, même après plusieurs jours hors ligne.

- **Poussée** : une mutation de note peut porter `task_checks: [{ at, count }]`, à côté de `data`. Le client note à chaque écriture locale les tâches cochées et décochées (`task_log` dans l'`outbox`, `web/src/helpers/task_log.ts`) et n'envoie que des dates et des nombres.
- **Serveur** : nouvelle table `note_task_checks` (`checked_at` donné par l'appareil, `created_at` à la réception), remplie dans la transaction de la mutation. Une date future ou plus ancienne que la fenêtre de 371 jours est remplacée par l'heure de réception. Un champ mal formé ne fait jamais refuser la note.
- **Anciens clients** : sans `task_checks`, le serveur compare les deux corps et date de la réception, comme avant.
- **Ne comptent plus** : la restauration d'une révision et le texte modifié d'une tâche déjà cochée.
- **`GET /api/stats/task-checks`** : chaque entrée porte `note_id` ; le curseur `next_since` suit la réception, pas la date de l'appareil.
- **Notes purgées** : le cache local est relu en entier au plus une fois par jour, à l'ouverture des statistiques, et perd les coches que le serveur n'a plus.
- **Migration** : `1799000000000_create_note_task_checks_table.ts` convertit les révisions encore conservées, sous leur identifiant (les appareils ne comptent rien deux fois). Les restaurations déjà faites ne s'y distinguent pas d'une modification. L'index `note_revisions (user_id, created_at, id)`, devenu inutile, est retiré.
- Protocole décrit dans `docs/sync-protocol.md`, « Tâches cochées ».
