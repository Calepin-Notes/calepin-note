# 2026-12-28 : l'erreur du serveur ne déplace plus la page (#327)

- L'alerte de synchronisation (`SyncProblemAlert`) est une carte superposée, en bas à droite (toute la largeur sur téléphone), au-dessus des notices et du bouton « Nouvelle note ». Elle ne dépend plus de l'en-tête de l'app : l'éditeur garde sa position quand elle apparaît et disparaît.
- Les erreurs du serveur et du stockage local peuvent être masquées (« Masquer ce message ») : l'indicateur de synchronisation les signale toujours et permet de réessayer. La carte revient si la cause change ou si la panne se reproduit après une synchronisation réussie. Une session expirée ne se masque pas : la reconnexion n'est proposée que là.
- Même comportement dans la fenêtre de note de l'application de bureau.
- Tests : `web/e2e/sync_problem.spec.ts`, `SyncProblemAlert.spec.ts`.
