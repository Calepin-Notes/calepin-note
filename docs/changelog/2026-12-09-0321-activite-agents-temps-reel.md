# 2026-12-09

## Activité des agents et signaux temps réel

- **`agent_activity`** : une ligne par appel d'outil (`token_id`, `token_name`, `tool`, `action` `read`/`write`/`trash`, `note_id`, `sync_seq`, `created_at`), écrite sous le verrou de sync. Entité tirée seulement (`pullOnlyEntities`) : renvoyée par `GET /api/sync/pull`, refusée par une poussée. Conservée 30 jours : `node ace agents:purge-activity [--days=30]` côté serveur, purge à chaque tirage côté client.
- **Auteur des révisions (issue #12)** : nouvelle colonne `note_revisions.author_kind` (`user` ou `token`), exposée dans l'historique. Un jeton nommé « user » n'est plus pris pour l'utilisateur ; l'historique affiche « par l'agent <nom> ».
- **Temps réel** : AdonisJS Transmit (SSE). Canal `users/<id>` réservé à son utilisateur (routes `/__transmit/*` derrière la session). Messages `agent_activity` et `changed`, sans contenu ; un signal déclenche un tirage 300 ms plus tard. Le serveur signale aussi les poussées acceptées, pour que les autres appareils tirent tout de suite. Une seule instance de serveur pour l'instant.
- **Copies de conflit (issue #18)** : elles ne portent jamais `agent_unread` ; test ajouté.

Fichiers : `server/app/models/agent_activity.ts`, `server/app/services/agent_activity_service.ts`, `realtime_service.ts`, `server/app/transformers/agent_activity_transformer.ts`, `server/commands/agents_purge_activity.ts`, `server/config/transmit.ts`, `server/start/transmit.ts`, `server/start/routes/realtime.ts`, `server/database/factories/agent_activity_factory.ts`, migrations `create_agent_activity_table` et `add_author_kind_to_note_revisions_table`, `web/src/api/realtime.ts`, `web/src/sync/local_store.ts`, `web/src/db/database.ts` (version 4), `docs/sync-protocol.md`.
