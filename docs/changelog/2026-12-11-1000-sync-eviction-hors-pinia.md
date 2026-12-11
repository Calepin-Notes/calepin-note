# 2026-12-11 — Sync : l'éviction des pièces jointes ne dépend plus de Pinia

- `applyPullPage` (`web/src/sync/local_store.ts`) ne dépend plus du store Pinia des pièces jointes : elle renvoie les identifiants des pièces jointes supprimées par la page tirée.
- `SyncEngine` gagne l'option `onAttachmentsRemoved(ids)`, appelée après chaque page qui supprime des pièces jointes.
- Le store `sync` la branche sur `useAttachmentsStore().evict(ids)` : les URL d'objet des fichiers supprimés sur un autre appareil sont toujours révoquées.
- Sans Pinia actif (tests du moteur, futur worker ou contexte Tauri), l'appelant reçoit quand même les identifiants et décide quoi en faire.
- Tests : `local_store_attachments.spec.ts`, `engine_attachments.spec.ts` (nouveau), `stores/sync.spec.ts`.
