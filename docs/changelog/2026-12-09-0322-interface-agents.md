# 2026-12-09

## Interface des agents IA (SPEC §8.7)

- **Réglages › Agents IA** : création d'un jeton (nom, accès), affichage unique du jeton et de la commande `claude mcp add --transport http …` avec boutons de copie ; liste avec accès, date de création et dernière utilisation ; révocation après confirmation.
- **Barre latérale › Agents IA** : agents connectés (appel dans les 5 dernières minutes) et dernières actions sur des notes (« claude-code a écrit Plan »), un clic ouvre la note. Masquée sans activité.
- **Clignotement** : une note lue ou écrite par un agent clignote 3 s dans la liste (signal SSE, ou ligne d'activité récente tirée) ; sans animation si l'utilisateur la désactive.
- **Marque « Écrite par un agent »** : sur les notes créées ou modifiées par un agent, jusqu'à leur ouverture ; l'effacement est synchronisé et ne change pas la date de modification.
- **Copie des identifiants** : « Copier l'identifiant » dans les menus des notes, des carnets et des tags (le crayon des tags devient un menu « Modifier » / « Copier l'identifiant ») ; un avis confirme la copie.
- **Éditeur** : une modification faite par un agent sur la note ouverte garde le curseur et l'historique d'annulation de l'utilisateur (test ajouté).
- Textes en français et en anglais.

Fichiers : `web/src/stores/agents.ts`, `web/src/helpers/agent_activity.ts`, `web/src/components/sidebar/SidebarAgents.vue`, `web/src/components/settings/agents/` (`AgentsSection.vue`, `TokenCreateDialog.vue`, `TokenRow.vue`, `CopyableValue.vue`), `web/src/components/app/CopyNotice.vue`, `web/src/composables/useCopy.ts`, `useAccessTokens.ts`, `web/src/api/tokens.ts`, `account.ts`, `web/src/components/notes/NoteListItem.vue`, `web/e2e/agents.spec.ts`.
