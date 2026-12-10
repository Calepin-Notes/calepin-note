# 10 décembre 2026 : configuration JSON pour connecter un agent

Issue #83 (partie vérifiée). Référence : `docs/reference-app-design-analysis.md`, SPEC §8.7.

## Comportement

- Après la création d'un jeton (Réglages › Agents IA), le dialogue propose un choix « Connecter avec » : **Claude Code** (commande inchangée) ou **Autres agents** (configuration JSON `mcpServers` avec l'adresse du serveur et l'en-tête `Authorization: Bearer`).
- Un seul bloc à copier est affiché à la fois, avec une phrase d'aide sous le bloc.
- Le choix revient à Claude Code à chaque nouveau jeton ; rien n'est mémorisé (le jeton n'est affiché qu'une fois).

## Reste à faire

- Commande prête à coller pour **Codex** : sa syntaxe n'a pas pu être vérifiée dans la documentation officielle depuis cet environnement (hôte bloqué). Elle sera ajoutée comme troisième choix une fois vérifiée ; l'issue #83 reste ouverte.

## Code

- `shared/src/agents.ts` : `mcpServerUrl()`, `mcpConnectConfig()`, `mcpConnectTargets`, `mcpConnectSnippets()`.
- `web/src/components/settings/agents/TokenCreateDialog.vue` : choix de la cible (`BaseRadioGroup`), bloc et aide selon la cible.
- `web/src/components/settings/agents/CopyableValue.vue` : retours à la ligne conservés (JSON indenté).
- Textes : `settings.agents.connectWith`, `targets`, `snippets`, `snippetHints` (fr + en) ; `settings.agents.command` retiré.
- `README.md` : exemple de configuration JSON.

## Tests

- `shared/src/agents.spec.ts`, `web/src/components/settings/agents/AgentsSection.spec.ts`, `web/e2e/agents.spec.ts`.
