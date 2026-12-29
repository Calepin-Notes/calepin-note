# 2026-12-29 : les tests e2e attendent l'envoi réel des changements (#375)

- `web/e2e/agents.spec.ts` échouait parfois sur `E_NOTEBOOK_NOT_FOUND` : le test attendait le texte « Synced », encore à l'écran depuis la synchro précédente, et l'agent appelait le serveur avant l'envoi du carnet.
- Nouvel utilitaire `expectPushed(page)` (`web/e2e/synced.ts`) : il attend que la file d'envoi de l'appareil (`outbox`, dans IndexedDB) soit vide, puis le texte « Synced ». Une entrée ne quitte la file qu'avec la réponse du serveur.
- La même attente est remplacée partout où un test compte sur le serveur juste après un changement local : `account_deletion`, `agents`, `attachments_offline`, `export`, `import`, `note_window`, `notes`, `onboarding` et `sync`. Les attentes du premier chargement et du mode hors ligne ne changent pas.
- `sync.spec.ts` vérifie l'utilitaire avec un serveur lent.
