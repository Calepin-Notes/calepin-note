# 2026-12-09

## Phase 7 : serveur MCP

Les agents IA (Claude Code ou tout client MCP) accèdent aux notes par `POST /mcp` (SPEC §10).

- **SDK** : SDK MCP TypeScript v2 (`@modelcontextprotocol/server` 2.4, ligne stable depuis juillet 2026), transport Streamable HTTP sans état, monté dans AdonisJS par la face `fetch` du gestionnaire (`createMcpHandler`). Écart assumé avec SPEC §3 qui citait le SDK sans version : la v1 est en fin de vie. La 2.5.0, publiée la veille, est écartée par la politique d'âge minimal des paquets de pnpm.
- **Authentification** : `Authorization: Bearer <jeton>` uniquement (garde `api` d'AdonisJS, jetons hachés). Sans jeton valide : 401 avec `WWW-Authenticate: Bearer` (point d'entrée prévu pour OAuth plus tard). Une page d'un autre site (en-tête `Origin`) est refusée en 403. Un cookie de session ne suffit pas. Route exclue du CSRF (aucun cookie n'y authentifie).
- **Outils** : lecture pour tous les jetons (`search_notes`, `read_note`, `list_notebooks`, `list_tags`, `list_templates`) ; écriture pour les jetons `read_write` (`create_note`, `update_note`, `append_to_note`, `set_status`, `trash_note`, `create_notebook`, `rename_notebook`, `create_tag`). Un jeton `read` ne voit pas les outils d'écriture. Annotations MCP (`readOnlyHint`, `destructiveHint`, `idempotentHint`).
- **Règles** : toute écriture passe par `EntityWriteService` (révision, `sync_seq`, verrou par utilisateur, historique avec le nom du jeton comme auteur) et met `agent_unread` sur la note. `update_note` refuse une `base_revision` périmée et renvoie la version actuelle. Pas de suppression définitive. Carnet désigné par identifiant ou par nom (ambigu : erreur listant les identifiants) ; tags par nom, créés s'ils manquent ; `tags` d'`update_note` remplace l'ensemble.
- **Modèles** : `create_note(template)` applique titre, corps, tags, carnet (chemin créé s'il manque) et statut du modèle, dates rendues dans le fuseau du compte ; les blocs `<!-- agent: … -->` sont lus par `list_templates`.
- **Recherche** : plein texte PostgreSQL (`simple`, accents ignorés par `unaccent`, syntaxe `websearch`) sur le titre et les 100 000 premiers caractères du corps, plus titre proche (`pg_trgm`) ; filtres tag, carnet, statut ; 20 résultats par défaut, 100 au plus ; corbeille exclue.
- **Erreurs** : une erreur métier revient à l'agent comme résultat `isError` lisible (code et conseil) ; une erreur imprévue est journalisée sans contenu et renvoyée sans détail.
- **Limites** : 120 requêtes par minute et par compte, 600 par adresse IP (offre gratuite ; l'offre payante relèvera ces valeurs en phase 13).

Fichiers : `server/app/mcp/` (`mcp_handler.ts`, `read_tools.ts`, `write_tools.ts`, `tool_runner.ts`, `schemas.ts`), `server/app/controllers/mcp_controller.ts`, `server/app/middleware/mcp_auth_middleware.ts`, `server/app/services/agent_note_service.ts`, `agent_library_service.ts`, `note_search_service.ts`, `server/app/helpers/agent_notes.ts`, `agent_views.ts`, `mcp_request.ts`, `server/app/exceptions/agent_errors.ts`, `server/app/constants/agents.ts`, `search.ts`, `server/start/routes/mcp.ts`, migration `add_note_search_indexes`, tests `server/tests/functional/agents/mcp_*.spec.ts`.
