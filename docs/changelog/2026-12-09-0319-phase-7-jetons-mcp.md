# 2026-12-09

## Phase 7 : jetons MCP

- **Routes** : `GET /api/tokens` (liste, plus récent d'abord), `POST /api/tokens` (`{ name, ability }`, 201 avec le secret affiché une seule fois), `DELETE /api/tokens/:id` (204). Session et CSRF obligatoires : un jeton ne gère jamais les jetons.
- **Champs** : `id`, `name`, `ability` (`read` ou `read_write`), `created_at`, `last_used_at`. Jamais le secret, le haché ni le propriétaire.
- **Règles** : nom unique par compte (409 `E_TOKEN_NAME_TAKEN`, index unique `(tokenable_id, name)`) ; jeton d'un autre compte traité comme inexistant (404 `E_TOKEN_NOT_FOUND`) ; pas d'expiration, révocation immédiate ; secret préfixé `cpn_`. 30 créations par heure et par compte.
- **Nombre de jetons par offre** : reporté au `PlanService` (phase 13).

Fichiers : `server/app/services/access_token_service.ts`, `server/app/controllers/access_tokens_controller.ts`, `server/app/transformers/access_token_transformer.ts`, `server/app/validators/access_tokens.ts`, `server/app/exceptions/token_errors.ts`, `server/app/helpers/access_tokens.ts`, `server/start/routes/tokens.ts`, `shared/src/agents.ts`, migration `add_unique_name_to_auth_access_tokens_table`.
