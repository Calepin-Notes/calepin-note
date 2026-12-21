# 2026-12-21

## Agents IA : un seul endroit pour le contexte de vos projets (#257)

Les agents peuvent ranger les plans, décisions et recherches d'un projet dans un carnet de Calepin Notes plutôt que dans des fichiers `ai-plan.md` ou `todo.md` de chaque dépôt. La convention retenue reprend la structure de départ « Projet avec un agent IA » : **un carnet par projet, une étiquette par type de note**. Elle n'est pas imposée par le serveur.

- **Règle à coller** : Réglages › IA et agents, nouvelle section « Contexte de projet pour vos agents ». On choisit un carnet et une langue (français ou anglais, celle de l'interface par défaut), on copie la règle dans le fichier d'instructions du dépôt (`CLAUDE.md`, `AGENTS.md`…). La règle donne l'**identifiant** du carnet, que les outils MCP acceptent : elle reste juste si le carnet est renommé ou si deux carnets portent le même nom. Elle ne contient aucun jeton et est construite sur l'appareil (fonctionne hors ligne). Le carnet et la langue choisis sont retenus par compte sur l'appareil (`agents.rules.<userId>` dans `localStorage`, `web/src/helpers/agent_rules.ts`). Fonction `agentRulesSnippet()` dans `shared/src/agents.ts`, composant `web/src/components/settings/agents/AgentRulesSection.vue`, avis « Règle copiée ».
- **Assistant de premier lancement** : une fois le jeton créé, l'étape « Connectez votre agent IA » renvoie vers cette règle et vers son guide.
- **Serveur MCP** : les instructions envoyées à l'agent à l'initialisation disent qu'un projet a en général son carnet, à consulter avant une tâche et où écrire plutôt que dans des fichiers (`server/app/mcp/mcp_handler.ts`). Aucun outil ni aucune route ne change.
- **Galerie de modèles** : nouveau thème « Agents IA » avec trois modèles, chacun avec son bloc `<!-- agent: … -->` : « Contexte du projet » (`project-context`), « Notes de recherche » (`research-notes`), « Passation de session » (`session-handoff`). « Tâche pour un agent » et « Plan d'implémentation » passent du thème « Développement logiciel » à ce thème ; leurs clés ne changent pas, les copies déjà ajoutées sont reconnues.
- **Guide** : `docs/agent-context.md` (français) et `docs/agent-context.en.md`, affichés sur la page Aide après « Planifier avec votre agent », à l'ancre `/help#guide-context`. La section des réglages y renvoie.
- La page Aide affiche maintenant plusieurs guides (`web/src/components/help/HelpGuide.vue`, `guideIds` et `loadGuide()` dans `web/src/onboarding/guides.ts`).
- Un lien vers un guide (`/help#guide`, `/help#guide-context`) arrive sur sa section une fois les guides chargés, tant que le lecteur n'a pas fait défiler la page lui-même.
- Textes en français et en anglais ; section « Agents IA (serveur MCP) » du README mise à jour.

Reste ouvert dans #257 : la section sur les agents du site marketing (#252).
