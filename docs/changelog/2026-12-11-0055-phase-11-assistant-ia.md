# 2026-12-11 : phase 11, assistant IA en ligne (#132)

## Modifier une sélection avec l'IA (SPEC §8.7)

- Nouvelle commande d'éditeur « Modifier avec l'IA » (`assistant.edit`, Ctrl/Cmd+Alt+A, personnalisable), aussi en premier bouton de la barre de sélection et de la barre d'édition du téléphone. Sans sélection, avec plusieurs sélections, en lecture seule ou assistant désactivé : la commande est indisponible.
- Un panneau s'ouvre sous le passage : champ libre pour décrire la modification, préréglages (corriger, résumer, reformater, tableau, liste, diagramme Mermaid) et prompts personnels.
- La proposition s'affiche en **texte fantôme** à côté du passage, qui est barré ; elle arrive au fil de l'eau. **Tab** remplace le passage, **Échap** abandonne ; une barre en bas de l'éditeur offre les mêmes actions (Accepter, Abandonner, Arrêter pendant la génération) et l'état est annoncé aux lecteurs d'écran. Le remplacement est une étape d'annulation à part.
- Aucun appel sans demande explicite : pas de complétion automatique. Changer de note, modifier le passage ou abandonner annule la requête en cours.
- Contexte envoyé : le passage, le titre de la note (celui en cours de saisie) et le texte autour, limité à 12 000 caractères. La réponse est nettoyée (clôture ` ```markdown ` retirée, saut de ligne final du passage conservé).
- Erreurs affichées sous l'éditeur, par cas : clé refusée, limite de débit, réseau, refus du modèle, réponse coupée, réponse vide, autre erreur du fournisseur.

## Réglages (SPEC §8.7, §9)

- Nouvelle section « Assistant IA » dans les réglages : interrupteur général **désactivé par défaut**, fournisseur (Anthropic ou compatible OpenAI), modèle, adresse de l'API pour le compatible OpenAI (https obligatoire, http accepté pour `localhost` seulement ; clé facultative pour un modèle local), clé, état de la configuration.
- Prompts personnels : nom (60 caractères) et consigne (2000 caractères), 50 au plus, ajout, modification, suppression.
- **La clé reste sur l'appareil** : `localStorage`, par compte (`assistant.keys.<userId>`), jamais envoyée à notre serveur, avec un avertissement clair dans la section. « Oublier les clés » les efface ; la déconnexion avec effacement des données locales aussi. Réglages et prompts sont eux aussi par appareil (`assistant.settings.<userId>`, `assistant.prompts.<userId>`).
- Les appels partent du navigateur vers le fournisseur : aucun code serveur, aucune route ajoutée.

## Fournisseurs

- Anthropic : SDK officiel `@anthropic-ai/sdk` (chargé à la demande, morceau séparé de 435 Ko), flux `messages.stream`, modèle par défaut `claude-opus-5-5` (modifiable).
- Compatible OpenAI : `POST {adresse}/chat/completions` en flux SSE, lu par `sseData` (`web/src/helpers/sse.ts`).

## Fichiers créés (web/src)

- Helpers : `assistant_settings.ts`, `assistant_prompts.ts`, `assistant_errors.ts`, `assistant_placement.ts`, `sse.ts`.
- `api/assistant.ts` (`streamEdit`), `editor/assistant.ts` (extension CodeMirror : session, texte fantôme, Tab/Échap), `stores/assistant.ts`, `composables/useAssistant.ts`.
- Composants : `editor/AssistantPrompt.vue`, `editor/AssistantProposalBar.vue`, `settings/assistant/AssistantSection.vue`, `settings/assistant/AssistantPrompts.vue`, `base/BaseTextArea.vue`.
- Langues : `locales/{fr,en}/assistant.json`.

## Tests

- Web : 2699 tests Vitest (helpers, client des fournisseurs, extension d'éditeur, store, composants).
- Playwright : `assistant.spec.ts` (8 parcours, fournisseur simulé) : réglages et persistance, commande indisponible sans configuration, proposition acceptée par Tab et conservée après rechargement, abandon par Échap, préréglage, prompt personnel, erreur de clé, fournisseur compatible OpenAI.

## Limites connues

- Production : la CSP devra autoriser les hôtes des fournisseurs, y compris une adresse choisie par l'utilisateur (#133).
- Réglages et prompts personnels ne suivent pas le compte d'un appareil à l'autre (#134).
- Suites possibles : liste des modèles lue chez le fournisseur, test de la clé depuis les réglages, nouvelle tentative après une erreur (#135).
- Application de bureau : clés dans le trousseau du système (#111). Commande dans la palette (#32).
