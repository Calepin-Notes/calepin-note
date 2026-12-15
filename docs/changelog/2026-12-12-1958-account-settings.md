# 2026-12-12

## Réglages du compte : adresse e-mail, mot de passe et langue (#164, phase 13)

Nouvelle section « Compte » en tête des réglages (SPEC §9, `PATCH /api/account`).

### Langue

- `PATCH /api/account` accepte `locale` (`fr` | `en`), déjà stocké dans `users.locale` et renvoyé par `AuthUser`.
- La langue choisie dans les réglages (ou dans le sélecteur de langue de l'application) s'applique aussitôt, est gardée sur l'appareil tant que le serveur ne l'a pas enregistrée (comme le thème), puis suit le compte sur tous les appareils. Les e-mails transactionnels l'utilisent déjà.

### Mot de passe

- `PATCH /api/account` avec `password` et `currentPassword` (obligatoire dès qu'`email` ou `password` est envoyé, sinon 422 sans rien écrire). Mêmes règles qu'à l'inscription.
- Mot de passe actuel faux : 400 `E_WRONG_PASSWORD`. Les erreurs sont comptées par compte (5 en 20 minutes, puis 429).
- Les **autres sessions** du compte sont fermées, la session courante reste ouverte. Pour cela, chaque connexion (mot de passe, double authentification, inscription) **étiquette** désormais sa session avec l'id de l'utilisateur (étiquetage de sessions d'AdonisJS, colonne `sessions.user_id` du stockage en base). À la déconnexion, la session (qui reste en vie, avec son secret CSRF) est désétiquetée : fermer plus tard les sessions de l'utilisateur ne la touche pas. Les sessions ouvertes avant ce changement ne sont pas étiquetées et ne sont donc pas fermées.
- Conséquence : la réinitialisation du mot de passe, qui supprimait déjà les lignes `sessions` de l'utilisateur, ferme désormais réellement ses sessions (`user_id` n'était jamais renseigné auparavant).

### Adresse e-mail

- `PATCH /api/account` avec `email` et `currentPassword` : l'adresse ne change pas tout de suite. Un lien à usage unique (valable 24 h, stocké haché) part vers la **nouvelle** adresse ; une nouvelle demande annule la précédente.
- Adresse déjà utilisée par un autre compte : 409 `E_EMAIL_TAKEN` (même réponse qu'à l'inscription) ; adresse identique à l'actuelle : 422 `E_EMAIL_UNCHANGED`. Envois limités par compte (même plafond que les autres e-mails, 5 par 15 minutes par défaut).
- `POST /api/account/email/confirm` (`{ token }`, public, limité par IP) : bascule le compte sur la nouvelle adresse, la marque vérifiée, révoque les autres liens en attente (vérification, réinitialisation) et envoie un avis à l'**ancienne** adresse avec un lien « Réinitialiser mon mot de passe ». Page web `/confirm-email-change`.
- Migration `add_new_email_to_user_tokens_table` : colonne `user_tokens.new_email` et type de jeton `email_change`.

### Fichiers créés

- Serveur : `app/services/email_change_service.ts`, `app/services/user_sessions.ts`, `app/helpers/sessions.ts`, `app/controllers/email_change_controller.ts`, `app/mails/email_change_mail.ts`, `app/mails/email_changed_notice_mail.ts`, `app/validators/rules/credentials.ts`, la migration, les textes `emails.emailChange` / `emails.emailChanged` et les erreurs `E_EMAIL_UNCHANGED` / `E_WRONG_PASSWORD` (fr et en).
- Web : `components/settings/account/` (`AccountSection`, `LanguageField`, `EmailChangeForm`, `PasswordChangeForm`), `pages/auth/ConfirmEmailChangePage.vue`, textes `settings.account` et `auth.emailChange`.
- Tests : fonctionnels (`tests/functional/account/`, étiquetage des sessions), intégration des services, e-mails, transformer, Vitest des composants et du store, Playwright `e2e/account.spec.ts`.
