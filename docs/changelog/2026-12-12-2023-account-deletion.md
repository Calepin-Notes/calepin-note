# 2026-12-12 — Suppression du compte avec délai de grâce de 30 jours (#165, #69)

Phase 13, tranche c. SPEC §9 (`DELETE /api/account`) et §12 (« la suppression d'un compte efface toutes ses données »).

## Serveur

- `DELETE /api/account` (session web, `throttleTwoFactorIp`) : corps `{ password, code?, recoveryCode? }`. Le mot de passe est vérifié, plus un code TOTP ou de récupération si la double authentification est activée (nouvelle méthode `TwoFactorService.confirmIdentity`, comptée sur le compteur des routes du compte ; le code est consommé). Réponse 200 `{ purgeAt }`.
  - `users.deleted_at` est posé (colonne existante ; nouvel index partiel `users_deleted_at_pending_index`).
  - Jetons MCP (`auth_access_tokens`) et liens d'e-mail (`user_tokens`) supprimés dans la même transaction.
  - Toutes les sessions étiquetées du compte sont fermées (`SessionCollection`) ; la session courante est déconnectée.
  - E-mail de confirmation `AccountDeletionMail` (fr/en selon la langue du compte, langue par défaut sinon) : date d'effacement dans le fuseau du compte et lien de connexion pour annuler.
  - Erreurs : 400 `E_INVALID_CREDENTIALS`, 401 `E_TWO_FACTOR_INVALID_CODE`, 422 validation, 401 sans session.
- Toute connexion ouverte étiquette désormais sa session avec l'id du compte (`TwoFactorSession.open`), ce qui permet de la fermer à la suppression.
- Les fournisseurs d'utilisateurs des gardes `web` et `api` (`config/auth.ts`) refusent un compte en attente de suppression : une session ou un jeton restés ouverts (session antérieure à l'étiquetage, par exemple) n'authentifient plus personne. Toutes les requêtes authentifiées en héritent (routes, sync, abonnement temps réel, MCP).
- Connexion d'un compte en attente de suppression :
  - mauvais mot de passe : échec générique habituel (`E_INVALID_CREDENTIALS`) ;
  - bon mot de passe (et bon code si la double authentification est activée) : aucune session, 403 `E_ACCOUNT_PENDING_DELETION` avec `purgeAt` dans le corps (les erreurs de domaine peuvent maintenant porter des champs en plus via `DomainException.details`).
- `POST /api/account/restore` (invité, `throttleAuth`) : annule la suppression et ouvre la session. **Choix retenu** : la preuve des identifiants reste côté serveur, dans la session (`AccountRestoreSession`, clé `account.restore`, 10 minutes, identifiant de session régénéré), comme l'étape de double authentification. Rien de secret n'est renvoyé au client et les identifiants ne sont pas renvoyés une seconde fois. Sans connexion récente, ou si le compte a été purgé entre-temps : 401 `E_ACCOUNT_RESTORE_EXPIRED`.
- Autres portes vérifiées : l'inscription avec l'adresse réservée répond 409 `E_EMAIL_TAKEN` comme pour tout compte existant ; `forgot-password` n'envoie rien ; un lien de réinitialisation ou de vérification émis avant la suppression ne fonctionne plus.
- Purge quotidienne : commande `node ace accounts:purge-deleted` (`AccountDeletionService.purgeDue`), à planifier chaque jour (cron, Europe/Paris). Pour chaque compte supprimé depuis plus de 30 jours, sous verrou de sa ligne : fichiers des pièces jointes et leurs lignes via `AttachmentService.deleteAllForUser` (#69), puis suppression de l'utilisateur (toutes les tables qui le référencent sont en `ON DELETE CASCADE`, vérifié), puis de ses lignes `sessions`. Idempotente, journalisée (sans donnée personnelle) ; un compte dont les fichiers ne peuvent pas être effacés est gardé pour le passage suivant et la commande sort en erreur.

## Web

- Réglages : nouvelle section « Supprimer le compte » (`components/settings/DeleteAccountSection.vue`), hors ligne indisponible. Confirmation explicite en deux temps : avertissement, puis mot de passe (et code de double authentification le cas échéant).
- Après suppression (`stores/account_deletion.ts`) : arrêt de la sync, de l'agent, des pièces jointes et de la bibliothèque, base Dexie locale et clés de l'assistant IA effacées, session oubliée, puis page de connexion avec un message et la date d'effacement (`?deleted=<date>`).
- Connexion : un compte en attente de suppression affiche « Compte en cours de suppression » avec la date et « Annuler la suppression » (`components/auth/PendingDeletionStep.vue`), y compris après l'étape de double authentification.
- Textes fr/en dans `locales/*/account_deletion.json` ; deux nouveaux codes d'erreur dans `common.errors`.

## Contrat partagé

- `shared/src/account_deletion.ts` : `accountDeletionGraceDays` (30), `accountRestoreMinutes` (10), `DeleteAccountInput`, `AccountDeletionResponse`, `accountDeletionErrorCodes`, `AccountPendingDeletionBody`, `accountPurgeDate`, `isAccountDueForPurge`, `isAccountPendingDeletionBody`.

## Tests

- Serveur : tests functional (`tests/functional/account/account_deletion.spec.ts`), intégration du service et de la purge (aucune ligne d'aucune table liée au compte ni aucun fichier ne reste, les données des autres comptes sont intactes, idempotence, échec du disque), unitaires (erreurs, helpers, e-mail), `TwoFactorService.confirmIdentity`.
- Web : Vitest (API, helper, stores `auth` et `account_deletion`, `DeleteAccountSection`, `PendingDeletionStep`, `LoginPage`, `TwoFactorStep`, `SettingsPage`) et parcours Playwright `e2e/account_deletion.spec.ts`.
