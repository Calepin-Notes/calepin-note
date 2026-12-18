# 2026-12-18

## Déploiement : tâches planifiées avec @adonisjs/queue (#219, phase 16)

Troisième tranche de la phase 16 (SPEC §11.16, parapluie #222). Elle reprend #10 et #45.

- **`@adonisjs/queue` 0.8.0** (paquet officiel AdonisJS 7, version épinglée) avec l'adaptateur base de données : les jobs et les planifications sont stockés dans PostgreSQL, sans Redis.
  - `config/queue.ts` : un seul adaptateur, `database`. Le worker regarde ses tables toutes les 30 s (`idleDelay`), largement assez pour des tâches quotidiennes, au lieu de 2 s par défaut.
  - Migration `create_queue_tables` : tables `queue_jobs` et `queue_schedules`.
  - Après une mise à jour du paquet, lancer `node ace queue:migrate` (à reprendre dans le guide #221).
- **Trois jobs** dans `server/app/jobs/`. Chacun appelle le service déjà utilisé par la commande `ace` correspondante, qui reste disponible pour une purge à la main.
  - `PurgeSyncMutations` : réponses de poussée de plus de 30 jours (#10).
  - `PurgeAgentActivity` : activité des agents de plus de 30 jours (#45).
  - `PurgeDeletedAccounts` : comptes supprimés depuis plus de 30 jours, avec leurs pièces jointes. Si un compte n'a pas pu être effacé, le job échoue pour que l'échec soit enregistré, et le compte est retenté le lendemain.
  - Aucun nouvel essai le jour même : les purges sont idempotentes et le passage suivant reprend ce qui manque. Les échecs restent 30 jours dans `queue_jobs` (`removeOnFail`), pour que l'administrateur puisse les voir.
- **`server/start/scheduler.ts`** : chaque nuit, heure de Paris, à heures décalées (3 h 15, 3 h 30 et 3 h 45). Ce fichier est chargé par le serveur HTTP seulement. Chaque démarrage redéfinit les planifications sans les remettre à zéro, et un passage manqué pendant un arrêt est rattrapé une fois au redémarrage du worker. `node ace queue:scheduler:list` les affiche.
- **Service `worker`** dans `docker/docker-compose.prod.yml` :
  - même image que l'app, commande `node ace queue:work` ;
  - monte le volume des pièces jointes, car la purge des comptes efface leurs fichiers ;
  - démarre après les migrations ;
  - le contrôle de santé HTTP de l'image est désactivé pour lui (il n'a pas de serveur HTTP). En cas de plantage, `restart: unless-stopped` le relance.
- **Transmit** garde le transport en mémoire : la stack lance une seule instance de l'app. Le transport Redis, nécessaire seulement avec plusieurs instances, est suivi dans #225.
- **Tests** :
  - jobs (services remplacés via le conteneur) : fenêtre de rétention transmise, fenêtre invalide refusée sans rien supprimer, échec de la purge des comptes ;
  - planification : les trois créneaux, le fuseau et les fenêtres de rétention, et chaque commande `*:purge-*` a son job planifié ;
  - test de fumée Docker : l'app affiche les trois planifications, puis une planification est rendue échue par SQL et le worker exécute réellement la purge.
