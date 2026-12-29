# 2026-12-29 16:00 : la synchronisation attend ce que le serveur demande (#16)

Quand le serveur refusait une requête de synchronisation parce qu'il y en avait trop (429), l'app réessayait selon son propre délai (2 s, 4 s… jusqu'à 5 min) sans lire l'en-tête `Retry-After`, qui dit quand revenir : trop tôt, elle était refusée de nouveau ; trop tard, elle restait en retard pour rien.

- **L'attente demandée remplace le délai exponentiel.** Elle se lit en secondes ou en date HTTP, comptée depuis l'heure du serveur (en-tête `Date`) quand il la donne, car l'horloge de l'appareil peut être fausse. Elle est bornée entre 2 s et 5 min ; une valeur illisible compte comme absente.
- **Rien ne la raccourcit**, ni le retour du réseau, ni le retour au premier plan, ni un signal temps réel. « Synchroniser maintenant » essaie tout de suite, et un cycle réussi met fin à l'attente.
- Une attente demandée pour l'envoi n'est pas oubliée si la réception échoue pour une autre raison dans le même cycle.
- **App de bureau comprise** : son transport natif rend déjà les en-têtes de la réponse, des tests le garantissent maintenant (TypeScript et Rust).

Fichiers créés : `web/src/helpers/retry_after.ts` (lecture de l'en-tête), `web/src/sync/engine_retry_after.spec.ts`. `ApiError.retryAfterMs` porte l'attente, `SyncTriggers.hold()` la fait respecter. Protocole : `docs/sync-protocol.md`, « Cycle ».
