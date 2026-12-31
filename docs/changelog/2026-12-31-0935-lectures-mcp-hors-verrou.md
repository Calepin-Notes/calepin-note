# 2026-12-31 : les outils de lecture MCP ne bloquent plus la synchronisation (#47)

**Problème** : chaque appel d'outil MCP, lectures comprises, tenait le verrou de synchronisation de l'utilisateur pendant toute sa durée. Une recherche lente d'un agent (`search_notes`) retardait donc d'autant les poussées des apps du même compte.

## Comportement

- **Les outils de lecture** (`search_notes`, `read_note`, `list_notebooks`, `list_tags`, `list_templates`, `list_attachments`, `read_attachment`) lisent hors du verrou, puis le prennent le temps d'écrire leur ligne `agent_activity`.
- Les requêtes en base d'une même lecture partagent un seul instantané (`REPEATABLE READ`) : une poussée validée entre deux requêtes n'est pas vue à moitié. Exception : `read_attachment` lit, comme avant, sur sa propre connexion.
- **Un jeton révoqué pendant une lecture** : la révocation n'attend plus la fin de la lecture, et l'agent reçoit `E_TOKEN_REVOKED` au lieu des données.
- **Inchangé** : les outils d'écriture (verrou, écriture et activité validées ensemble), le cloisonnement par propriétaire, et les lectures en erreur, qui n'écrivent pas d'activité.

## Mesures

Médianes, notes de 300 mots, PostgreSQL 16 local. « Poussée » : une note poussée pendant la recherche (7 à 9 ms sans recherche).

| Notes | Recherche | Durée de la recherche | Verrou avant | Verrou après | Poussée avant | Poussée après |
| - | - | - | - | - | - | - |
| 1 000 | mot rare | 260 → 246 ms | 249 ms | 2,3 ms | 260 ms | 9,8 ms |
| 1 000 | mot courant | 478 → 468 ms | 469 ms | 2,0 ms | 480 ms | 10,4 ms |
| 1 000 | deux mots | 356 → 328 ms | 347 ms | 2,2 ms | 347 ms | 9,5 ms |
| 5 000 | mot rare | 1 227 → 1 192 ms | 1 219 ms | 2,5 ms | 1 275 ms | 9,5 ms |
| 5 000 | mot courant | 2 357 → 2 254 ms | 2 349 ms | 2,3 ms | 2 351 ms | 9,3 ms |
| 5 000 | deux mots | 1 616 → 1 584 ms | 1 608 ms | 2,3 ms | 1 612 ms | 10,2 ms |

La recherche elle-même n'est pas plus rapide : elle ne bloque simplement plus rien.

## Technique

- `server/app/mcp/tool_runner.ts` : `run()` choisit `write()` (une transaction verrouillée) ou `read()` (lecture, puis courte transaction verrouillée) selon `ToolCallSpec.writes`.
- `AgentActivityService.checkToken()` : contrôle du jeton sans verrou de ligne, avant une lecture ; `holdToken()` le contrôle de nouveau au moment d'écrire l'activité.
- `docs/sync-protocol.md` mis à jour.
- Tests : `server/tests/functional/agents/mcp_sync_lock.spec.ts` (poussée pendant une lecture, instantané unique, jeton révoqué en cours de lecture, écriture toujours verrouillée), compléments dans `tool_runner.spec.ts` et `agent_activity_service.spec.ts`.
