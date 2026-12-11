# 2026-12-11 — Sync : une note ressuscitée retrouve ses pièces jointes

Corrige #148 : une note supprimée puis ramenée par une modification (le protocole fait gagner la modification) revenait sans ses images, lignes tombées et fichiers effacés.

- `AttachmentService.softDeleteForNote` prend maintenant la date de suppression de la note, la pose sur les lignes de pièces jointes et **ne supprime plus les fichiers** (leur purge reste à faire avec #68).
- Nouvelle méthode `AttachmentService.restoreForNote` : remet à `null` le `deleted_at` des pièces jointes tombées avec la note (même date exacte), avec un nouveau `sync_seq` pour que les appareils les retirent de leur état supprimé. Une pièce jointe supprimée seule reste supprimée.
- `SyncPushService` lit la date de suppression de la note avant d'appliquer la mutation, puis tombe ou restaure les pièces jointes selon le résultat.
- `docs/sync-protocol.md` mis à jour.
- Tests : `server/tests/functional/sync/push_attachments.spec.ts` (nouveau : suppression, résurrection, pièce jointe supprimée seule, cloisonnement) et `attachment_service.spec.ts`.
