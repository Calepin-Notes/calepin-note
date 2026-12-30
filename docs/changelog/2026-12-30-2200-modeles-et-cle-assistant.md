# 2026-12-30 : assistant IA, modèles du fournisseur, test de la clé et relance (#135)

## Réglages (Paramètres › IA et agents)

- **Afficher les modèles** : demande au fournisseur la liste de ses modèles et la propose dans une liste avec recherche. Le champ « Modèle » reste une saisie libre.
- **Tester la clé** : dit si le fournisseur accepte la clé. La demande est gratuite : aucun modèle ne tourne. OpenRouter publie sa liste sans clé, c'est donc `GET /key` qui y est interrogé. Pour un service personnalisé, le message dit seulement que le service a répondu : certains listent leurs modèles sans vérifier la clé.
- Rien ne part sans un clic. Changer de fournisseur, d'adresse ou de clé annule la demande en cours et efface la réponse. Sans réponse après 20 s, le fournisseur est dit injoignable. Une adresse changée sur un autre appareil doit d'abord être confirmée (#134).
- Le champ de la clé passe avant celui du modèle : la liste a besoin de la clé.

## Éditeur

- Une demande en erreur garde son passage marqué : **Réessayer** la renvoie avec la même consigne, le texte et les réglages du moment. Modifier le passage, changer de note ou « Fermer » abandonne la demande. Sur téléphone, l'erreur s'affiche en haut, au-dessus de la barre d'édition.
- Un refus du modèle est affiché avec les mots du fournisseur (`stop_details.explanation` chez Anthropic, `delta.refusal` au format OpenAI). La bascule vers un autre modèle d'Anthropic est retirée.

## Technique

- Les appels partent toujours de l'appareil, jamais de notre serveur ; l'application de bureau passe par le client natif, tenu à l'adresse du fournisseur. La Content-Security-Policy est inchangée.
- Fichiers créés : `web/src/api/assistant_provider.ts` (accès au fournisseur, extrait de `assistant.ts`), `web/src/api/assistant_models.ts`, `web/src/helpers/assistant_models.ts`, `web/src/composables/useProviderCheck.ts`, `web/src/composables/useAssistantFailureText.ts`, `web/src/components/editor/AssistantFailureAlert.vue`, `web/src/components/settings/assistant/AssistantProviderCheck.vue`.
