# 2026-12-11 : phase 11, assistant IA en ligne (#132)

## Modifier une sélection avec l'IA (SPEC §8.7)

- Nouvelle commande d'éditeur « Modifier avec l'IA » (`assistant.edit`, Ctrl/Cmd+Alt+A, personnalisable), aussi en premier bouton de la barre de sélection et de la barre d'édition du téléphone. Sans sélection, avec plusieurs sélections, en lecture seule ou assistant désactivé : la commande est indisponible.
- Un panneau s'ouvre sous le passage : champ libre pour décrire la modification, préréglages (corriger, résumer, reformater, tableau, liste, diagramme Mermaid) et prompts personnels.
- La proposition s'affiche en **texte fantôme** à côté du passage, qui est barré ; elle arrive au fil de l'eau. **Tab** remplace le passage, **Échap** abandonne ; une barre en bas de l'éditeur offre les mêmes actions (Accepter, Abandonner, Arrêter pendant la génération) et l'état est annoncé aux lecteurs d'écran. Le remplacement est une étape d'annulation à part.
- Aucun appel sans demande explicite : pas de complétion automatique. Changer de note, modifier le passage ou abandonner annule la requête en cours.
- Contexte envoyé : le passage, le titre de la note (celui en cours de saisie) et le texte autour, limité à 12 000 caractères. La réponse est nettoyée (clôture ` ```markdown ` retirée, saut de ligne final du passage conservé).
- Erreurs affichées sous l'éditeur, par cas : clé refusée, limite de débit, réseau, refus du modèle, réponse coupée, réponse vide, autre erreur du fournisseur.

## Réglages (SPEC §8.7, §9)

- Nouvelle section « Assistant IA » dans les réglages : interrupteur général **désactivé par défaut**, fournisseur, modèle, clé, état de la configuration.
- **N'importe quel fournisseur** : liste de fournisseurs connus, dont l'adresse est préremplie (Anthropic, OpenAI, Mistral, Google Gemini, OpenRouter, Groq, DeepSeek, xAI, Ollama, LM Studio), et « Autre (compatible OpenAI) » avec une adresse libre (https obligatoire, http accepté pour `localhost` seulement, clé facultative). Un modèle et une clé sont gardés par fournisseur : changer de fournisseur ne perd rien. Ollama et LM Studio tournent sur l'appareil, sans clé.
- Prompts personnels : nom (60 caractères) et consigne (2000 caractères), 50 au plus, ajout, modification, suppression.
- **La clé reste sur l'appareil** : `localStorage`, par compte (`assistant.keys.<userId>`), jamais envoyée à notre serveur, avec un avertissement clair dans la section. « Oublier les clés » les efface ; la déconnexion avec effacement des données locales aussi. Réglages et prompts sont eux aussi par appareil (`assistant.settings.<userId>`, `assistant.prompts.<userId>`).
- Les appels partent du navigateur vers le fournisseur : aucun code serveur, aucune route ajoutée.

## Fournisseurs

- Anthropic : SDK officiel `@anthropic-ai/sdk` (chargé à la demande, morceau séparé de 435 Ko), flux `messages.stream`, modèle par défaut `claude-opus-5-5` (modifiable).
- Tous les autres : format OpenAI, `POST {adresse}/chat/completions` en flux SSE, lu par `sseData` (`web/src/helpers/sse.ts`). Les adresses connues sont dans `providerProfiles` (`web/src/helpers/assistant_settings.ts`).
- Un fournisseur qui refuse les appels faits depuis un navigateur (CORS) ne peut pas être joint depuis l'application web : l'erreur le dit et invite à en choisir un autre. Rien ne passe par notre serveur.

## Fichiers créés (web/src)

- Helpers : `assistant_settings.ts`, `assistant_prompts.ts`, `assistant_errors.ts`, `assistant_placement.ts`, `sse.ts`.
- `api/assistant.ts` (`streamEdit`), `editor/assistant.ts` (extension CodeMirror : session, texte fantôme, Tab/Échap), `stores/assistant.ts`, `composables/useAssistant.ts`.
- Composants : `editor/AssistantPrompt.vue`, `editor/AssistantProposalBar.vue`, `settings/assistant/AssistantSection.vue`, `settings/assistant/AssistantPrompts.vue`, `base/BaseTextArea.vue`.
- Langues : `locales/{fr,en}/assistant.json`.

## Tests

- Web : 2699 tests Vitest (helpers, client des fournisseurs, extension d'éditeur, store, composants).
- Playwright : `assistant.spec.ts` (10 parcours, fournisseur simulé) : réglages et persistance, commande indisponible sans configuration, proposition acceptée par Tab et conservée après rechargement, abandon par Échap, préréglage, prompt personnel, erreur de clé, fournisseur choisi par son nom, service « Autre », fournisseur injoignable depuis le navigateur.

## Limites connues

- Production : la CSP devra autoriser les hôtes des fournisseurs, y compris une adresse choisie par l'utilisateur (#133).
- Réglages et prompts personnels ne suivent pas le compte d'un appareil à l'autre (#134).
- Suites possibles : liste des modèles lue chez le fournisseur, test de la clé depuis les réglages, nouvelle tentative après une erreur (#135).
- Fournisseurs qui refusent les appels d'un navigateur : joignables seulement depuis l'application de bureau, à venir (#136). Les adresses des fournisseurs nommés n'ont pas été vérifiées par un appel réel.
- Application de bureau : clés dans le trousseau du système (#111). Commande dans la palette (#32).

## Corrections après relecture (2026-12-11)

- Barre d'édition tactile : le bouton de l'assistant est désactivé tant qu'aucun passage n'est sélectionné (il ne faisait rien, sans retour).
- Fournisseurs au format OpenAI : une coupure de connexion pendant la réponse est signalée comme « fournisseur injoignable », et la connexion est fermée dès que la lecture s'arrête (`sse.ts`).
- Adresse d'un fournisseur « Autre » : plus de `URL.parse`, absent de Safari 17 et antérieurs.
- Champ de clé : `autocomplete="new-password"`, pour que le navigateur n'y propose pas le mot de passe du compte.
- Erreur 403 : le message du fournisseur est affiché (région ou modèle non autorisé, pas toujours une clé invalide).
- Anthropic : la demande passe par l'API bêta avec `fallbacks: "default"` (`server-side-fallback-2026-07-01`) : une demande déclinée par le modèle est reprise par le modèle de repli désigné par Anthropic, facturée sur la même clé. Sans effet sur un modèle qui n'a pas de repli.
- Le panneau d'invite suit le passage quand l'éditeur défile ; une erreur de l'assistant ne reste plus affichée après un changement de note.
- La politique de sécurité de contenu (CSP) reste à faire : issue #133.
