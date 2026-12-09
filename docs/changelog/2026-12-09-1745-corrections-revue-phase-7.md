# 2026-12-09

## Corrections de la revue de code de la phase 7 (#42)

- **Anciens clients** : `GET /api/sync/pull` ne renvoie l'activité des agents que si le client passe `include_activity=true` (`pullIncludeActivityParam`, `shared/src/sync.ts`). Une PWA d'avant la phase 7, sans table `agent_activity`, ne reçoit donc plus de ligne qui ferait échouer tout son tirage. Le client web envoie le paramètre.
- **Cycle de sync en double** : chaque poussée envoie l'en-tête `X-Sync-Client` (identifiant de l'onglet, `syncClientId` dans `web/src/api/sync.ts`). Le signal SSE `changed` le renvoie en `origin`, et l'onglet émetteur ne relance plus de cycle (`pullsOnSignal`, `web/src/helpers/agent_activity.ts`). Un en-tête absent ou invalide est ignoré (`syncClientOrigin`, `server/app/helpers/realtime.ts`).
- **Jeton révoqué pendant un appel MCP** : chaque appel verrouille la ligne de son jeton (`AgentActivityService.holdToken`). La révocation attend la fin de l'appel ; si le jeton a déjà disparu, l'appel est refusé avant toute écriture avec l'erreur `E_TOKEN_REVOKED` (`AgentTokenRevokedError`) au lieu de `E_INTERNAL`.
- **Écritures sans effet** : `update_note` n'écrit que les champs dont la valeur change (`changedNoteFields`). Un appel qui ne change que les tags ne prend plus de révision de note ; `set_status` avec le statut courant et `trash_note` sur une note déjà dans la corbeille n'écrivent rien. Dans ces cas, l'appel est enregistré comme une lecture (`recordedAction`, `server/app/helpers/agent_calls.ts`), sans signal `changed` ni marque « non lu ».
- **Seeder** : la note écrite par l'agent de démonstration est créée non lue, à la révision 2, par la factory, sans écriture directe hors portée propriétaire.
- **Historique** : une révision sans `author_kind` (cache ou serveur plus ancien) est attribuée d'après son auteur (`user`), et ne porte plus à tort le badge agent (`isOwnRevision`).
