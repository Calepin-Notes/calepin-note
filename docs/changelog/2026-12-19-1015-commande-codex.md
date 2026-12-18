# 2026-12-19

## Agents IA : commande de connexion pour Codex (#83)

Après la création d'un jeton MCP, le choix « Connecter avec » propose maintenant trois blocs, chacun avec son bouton Copier et le jeton déjà rempli : Claude Code, **Codex** et « Autres agents » (configuration JSON).

- **Codex** : son CLI (`codex mcp add`) ne prend pas le jeton en clair. Il le lit dans une variable d'environnement (`--bearer-token-env-var`). Le bloc donne donc deux lignes : `export CALEPIN_NOTES_MCP_TOKEN="cpn_…"`, puis `codex mcp add calepin-notes --url …/mcp --bearer-token-env-var CALEPIN_NOTES_MCP_TOKEN`. L'aide demande d'ajouter la ligne `export` au profil du shell.
- Le nom de la variable vient du nom court de la marque (`mcpTokenEnvVar` dans `shared/src/agents.ts`, avec `mcpConnectCodexCommand`).
- L'étape « Connecter votre agent IA » de l'assistant de premier lancement propose les mêmes trois choix, au lieu de la seule commande Claude Code.
- Nouveau composant `web/src/components/settings/agents/McpConnectSnippets.vue`, partagé par le dialogue des jetons et l'assistant.
- Textes en français et en anglais ; section « Agents IA (serveur MCP) » du README mise à jour.
