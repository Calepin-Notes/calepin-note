# 2026-12-11

## Double authentification, côté serveur (#141)

SPEC §5 (`users.totp_secret` chiffré, `users.recovery_codes` hachés) et §8.8. Contrat partagé : `shared/src/two_factor.ts`, `AuthUser.twoFactorEnabled`.

- **Activée** quand `users.totp_secret` n'est pas nul. TOTP RFC 6238 (SHA-1, 6 chiffres, 30 s) calculé par `otplib` 13, un pas de dérive d'horloge accepté de chaque côté.
- **Stockage** :
  - secret chiffré par le service de chiffrement d'AdonisJS (`APP_KEY`), lié au compte : une valeur copiée sur un autre compte ne s'y déchiffre pas (`TotpSecretVault`) ;
  - 10 codes de récupération (`K7QMX-4TPRD`), tirés du générateur aléatoire du système, hachés par `hash.make`, à usage unique ;
  - migration `add_totp_last_step_to_users_table` : colonne `users.totp_last_step` (bigint, nulle), dernier pas de temps accepté.
- **Activation** (session, `/api/account/two-factor`) :
  - `POST setup` `{ password }` → `{ secret, otpauthUrl }` ; rien n'est activé. Le secret en attente reste côté serveur, dans la session, chiffré et lié au compte, 15 minutes ; un nouveau `setup` le remplace. 409 `E_TWO_FACTOR_ALREADY_ENABLED` si elle est déjà active.
  - `POST confirm` `{ code }` → `{ recoveryCodes }` ; c'est seulement là qu'elle est active. 409 `E_TWO_FACTOR_SETUP_EXPIRED` sans activation en attente ou après 15 minutes (il faut recommencer), 401 `E_TWO_FACTOR_INVALID_CODE` si le code est faux.
  - `POST recovery-codes` `{ password, code | recoveryCode }` → `{ recoveryCodes }` ; les anciens codes cessent de fonctionner.
  - `DELETE /api/account/two-factor` `{ password, code | recoveryCode }` → 204 ; secret, codes et dernier pas effacés.
  - Mot de passe faux : 400 `E_INVALID_CREDENTIALS` ; code faux : 401 `E_TWO_FACTOR_INVALID_CODE` ; désactivée : 409 `E_TWO_FACTOR_NOT_ENABLED`.
- **Connexion en deux étapes** :
  - `POST /api/auth/login` est inchangé pour un compte sans double authentification. Avec : le mot de passe est vérifié comme avant (même limite), aucune session n'est ouverte, la réponse est 202 `{ twoFactorRequired: true }` ; l'identifiant du compte et l'heure sont gardés dans la session.
  - `POST /api/auth/two-factor` (non connecté) `{ code }` ou `{ recoveryCode }`, exactement l'un des deux → 200 et le même corps qu'une connexion. 401 `E_TWO_FACTOR_CHALLENGE_EXPIRED` sans connexion en attente ou après 10 minutes, 401 `E_TWO_FACTOR_INVALID_CODE` sinon. L'identifiant de session change à chaque étape.
  - `DELETE /api/auth/two-factor` (non connecté) → 204 : abandonne la connexion en attente (bouton « Retour »), le code n'est plus accepté sans ressaisir le mot de passe. Même réponse s'il n'y en a pas.
  - Le code est accepté tapé avec des espaces ; le code de récupération en minuscules, avec ou sans tiret.
- **Rejeu** : un code TOTP accepté (connexion, confirmation, régénération, désactivation) ne l'est plus jamais, ni ceux des pas précédents. Le code et le pas sont vérifiés sous verrou de ligne : le même code envoyé plusieurs fois en même temps ne passe qu'une fois ; de même pour un code de récupération.
- **Limites** :
  - seconde étape de la connexion : 5 codes erronés depuis une même adresse sur un compte bloquent cette adresse 20 minutes pour ce compte (429 `E_TOO_MANY_REQUESTS`), et 10 codes erronés toutes adresses confondues bloquent la connexion du compte 20 minutes. Quelqu'un qui connaît le mot de passe ne peut donc plus, depuis une seule adresse, empêcher le propriétaire de se connecter ;
  - routes du compte (session ouverte) : compteur à part, 5 codes ou mots de passe erronés bloquent 20 minutes ; les échecs de la connexion ne le touchent pas ;
  - un essai réussi remet ses compteurs à zéro ; seuls un mot de passe ou un code faux comptent (un refus d'état est rendu). Chaque essai est compté avant d'être vérifié : des envois simultanés ne dépassent pas la limite ;
  - par adresse IP : 10 requêtes par minute sur ces routes (`throttleTwoFactorIp`).
- **Autres entrées dans une session** : l'inscription ne connecte qu'un compte neuf ; la vérification d'e-mail et la réinitialisation du mot de passe n'ouvrent pas de session. Après une réinitialisation, la double authentification reste active et la connexion demande toujours le code.
- **`AuthUser.twoFactorEnabled`** dans `AuthUserTransformer` ; le secret, les codes et le dernier pas ne sont jamais sérialisés (`serializeAs: null`, vérifié par les tests).
- **Journaux** : activation, désactivation et secret illisible, avec l'identifiant du compte seulement ; jamais de code ni de secret.
- **Commande** `node ace two-factor:disable <email>` : désactive la double authentification d'un compte (secret, codes, dernier pas, compteur d'essais). Message clair si le compte n'existe pas (code de sortie 1) ou n'a pas de double authentification (rien à faire).
- Jetons MCP non concernés. Les comptes de démonstration du seeder restent sans double authentification.
- Messages d'erreur et de validation en français et en anglais (`resources/lang`).

### Fichiers créés

- `server/app/services/two_factor_service.ts`, `two_factor_session.ts`, `totp_service.ts`, `totp_secret_vault.ts`, `clock.ts`
- `server/app/controllers/two_factor_controller.ts`, `two_factor_challenge_controller.ts`
- `server/app/validators/two_factor.ts`, `server/app/validators/rules/not_with.ts`
- `server/app/helpers/two_factor.ts`, `server/app/constants/two_factor.ts`, `server/app/types/two_factor.ts`, `server/app/exceptions/two_factor_errors.ts`
- `server/commands/two_factor_disable.ts`
- `server/database/migrations/1796960294457_add_totp_last_step_to_users_table.ts`
- Tests : `server/tests/functional/two_factor/`, `server/tests/integration/two_factor/`, `server/tests/unit/helpers/two_factor.spec.ts`, `server/tests/unit/services/{totp_service,totp_secret_vault,clock}.spec.ts`, `server/tests/utils/two_factor.ts` ; état `withTwoFactor` de `UserFactory`.

- **Verrou de ligne court** : les hachages lents (mot de passe, codes de récupération comparés ou régénérés) sont calculés avant le `SELECT … FOR UPDATE` ; sous le verrou il ne reste que des comparaisons rapides (compte toujours protégé, même mot de passe, code pas encore dépensé).