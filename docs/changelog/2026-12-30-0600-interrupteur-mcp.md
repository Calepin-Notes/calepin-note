# 2026-12-30 : couper l'accès des agents IA

Issue #85.

- **Interrupteur par compte**, activé par défaut pour les comptes nouveaux et existants (`users.mcp_enabled`). Coupé, tout appel à `/mcp` est refusé (403 `E_MCP_DISABLED`, message en français ou en anglais) ; les jetons sont conservés et refonctionnent dès la réactivation. Une offre sans accès MCP reste refusée quel que soit l'interrupteur.
- L'interrupteur se trouve dans **Réglages › IA et agents** et dans l'étape « Connectez votre agent IA » de l'assistant de premier lancement. Il demande une connexion : l'accès n'est annoncé coupé qu'une fois la coupure confirmée par le serveur. Les autres appareils ouverts sont prévenus par le signal `account_changed`.
- **Barre latérale** : chaque agent est affiché avec sa dernière activité, connecté ou non (cinq au plus) ; accès coupé, le panneau reste visible, le dit et mène au réglage.
- `PATCH /api/account` accepte `mcpEnabled` (booléen strict) ; `GET /api/auth/me` et l'archive du compte (`mcp_enabled`) le donnent.

Fichiers créés : `server/database/migrations/1798602000000_add_mcp_enabled_to_users_table.ts`, `web/src/components/settings/agents/McpAccessToggle.vue`.
