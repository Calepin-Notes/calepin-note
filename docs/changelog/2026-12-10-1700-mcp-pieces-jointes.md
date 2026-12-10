# 2026-12-10 : outils MCP pour les pièces jointes (#43)

## Outils

- `list_attachments(note_id)` (jetons `read` et `read_write`) : pièces jointes actives d'une note (`id`, `note_id`, `filename`, `mime_type`, `size_bytes`, `sha256`). Note absente ou d'un autre compte : `E_NOTE_NOT_FOUND`.
- `read_attachment(id)` (tous les jetons) : métadonnées en JSON plus un bloc `image` (base64 et type MIME). Pièce absente, supprimée ou d'un autre compte : `E_ATTACHMENT_NOT_FOUND`, même réponse dans les trois cas.
- `add_attachment(note_id, filename, data)` (jetons `read_write` seulement) : `data` est l'image en base64 strict (sans préfixe `data:`). Le type vient des octets (magic bytes), jamais de l'agent. Mêmes contrôles que l'envoi des applications : 1 Mo au plus (`E_ATTACHMENT_TOO_LARGE`), png/jpeg/webp/gif (`E_ATTACHMENT_UNSUPPORTED_TYPE`), quota de 50 Mo par compte (`E_ATTACHMENT_QUOTA_EXCEEDED`).

## Comportements notables

- Chaque appel est journalisé dans `agent_activity` (`read` pour les deux lectures, `write` pour l'ajout, avec la note concernée) et signale les applications ouvertes.
- `add_attachment` s'exécute dans la transaction du `ToolRunner` (même verrou utilisateur, ligne d'activité comprise) via la nouvelle méthode `AttachmentService.storeWithin`. La note reçoit `agent_unread` : sa révision augmente d'un cran (une `base_revision` lue avant l'ajout sera périmée pour `update_note`).
- `ToolOutcome` accepte des `images` : le résultat de l'outil contient alors des blocs `image` après le bloc texte JSON.

## Fichiers

- `server/app/mcp/attachment_tools.ts`, `server/app/services/agent_attachment_service.ts`, `server/app/helpers/base64.ts`
- Modifiés : `tool_runner.ts`, `read_tools.ts`, `write_tools.ts`, `mcp_handler.ts`, `agent_views.ts`, `attachment_service.ts`, `README.md`
- Tests : `tests/functional/agents/mcp_attachments.spec.ts`, `tests/unit/helpers/base64.spec.ts`, `agent_views.spec.ts`, `tool_runner.spec.ts`
