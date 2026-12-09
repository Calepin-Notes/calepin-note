# 2026-12-09

## Limites de taille des écritures MCP

Corrections issues de la relecture de sécurité de la phase 7.

- `append_to_note` refuse un ajout qui ferait dépasser au corps la limite des apps (`entityFieldLimits.body`) : rien n'est écrit, l'agent reçoit l'erreur `E_FIELD_TOO_LONG` (422). Avant, la note dépassait la limite et ne pouvait plus être modifiée depuis les apps (poussée refusée).
- `create_note` avec un modèle vérifie aussi les champs venus du modèle (titre, corps, noms de tags, chemin de carnet) : un champ trop long donne `E_FIELD_TOO_LONG`, sauf si l'appel fournit sa propre valeur.
- La description de `update_note` précise que `base_revision` couvre le titre, le corps et le statut, et que `tags` remplace les tags tels qu'ils sont au moment de l'appel (dernière écriture gagnante).
- Nouveau : helper `fieldOverLimit` (`server/app/helpers/agent_notes.ts`), erreur `FieldTooLongError` (`server/app/exceptions/agent_errors.ts`), test d'intégration `tests/integration/agents/agent_note_service.spec.ts`.
