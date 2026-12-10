# 2026-12-10 : corrections de la revue serveur des pièces jointes (#67, #43)

## Corrections

- Fichiers orphelins : `AttachmentService` (envoi et `storeWithin`) supprime le fichier fraîchement écrit si la transaction est annulée (`trx.on('rollback')`). Un fichier préexistant (reprise d'envoi) n'est jamais supprimé.
- `add_attachment` ne touche plus la note : ni `agent_unread`, ni révision, ni `sync_seq` (`append_to_note` pose déjà `agent_unread` quand le corps change). Si la note a déjà une pièce jointe active de même SHA-256, elle est renvoyée avec `created: false` sans nouveau stockage. L'outil est déclaré idempotent.
- Limite de `data` de `add_attachment` ramenée à la longueur base64 exacte d'un fichier de 1 Mo (remplissage compris), contrôlée avant décodage.
- `PUT /api/attachments/:id` rejoué avec une autre note : `E_ATTACHMENT_CONFLICT` (409).
- `readLimited` : dès que la limite est dépassée, le flux est mis en pause et détaché, la lecture se termine immédiatement (plus de vidange). Nouveau helper `parseContentLength` : un `Content-Length` non numérique, négatif ou infini est refusé (`AttachmentTooLargeError`, 413).
- `GET /api/attachments/:id` : `Content-Security-Policy: default-src 'none'; sandbox` et `Vary: Cookie`.
- `AttachmentStorage` refuse tout identifiant qui n'est pas un UUID. Les outils MCP valident déjà `z.uuid()` (`entityId`).
- `AttachmentService.remove` : l'échec de suppression du fichier après validation est journalisé, sans faire échouer la requête.
- `softDeleteForNote` documente que seule la poussée de synchronisation supprime des notes (la corbeille MCP conserve les pièces jointes).

## Quota

`PlanService` n'existe pas encore (phase 13) : le quota reste la constante `maxAttachmentsBytesPerUser`.

## Tests

- `tests/integration/attachments/attachment_service.spec.ts` : annulation, reprise, autre note, `Content-Length` invalide, quota concurrent, échec de suppression, UUID du stockage.
- `tests/functional/agents/mcp_attachments.spec.ts` : note inchangée, idempotence par SHA-256, limite base64, fichier supprimé après annulation.
- `tests/unit/helpers/request_body.spec.ts`, `tests/functional/attachments/attachments_api.spec.ts` (en-têtes, autre note).
