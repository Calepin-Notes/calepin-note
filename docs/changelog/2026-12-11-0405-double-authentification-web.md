# 2026-12-11

## Double authentification, côté web (#141)

SPEC §8.8. Contrat partagé : `shared/src/two_factor.ts`, `AuthUser.twoFactorEnabled`. Côté serveur : `2026-12-11-0350-double-authentification-serveur.md`.

- **Connexion en deux étapes**, sur la page de connexion, sans nouvelle route :
  - quand `POST /api/auth/login` répond 202 `{ twoFactorRequired: true }`, la page affiche à la place du formulaire l'étape « Double authentification » ; le mot de passe saisi est effacé de la mémoire de la page ;
  - champ du code à 6 chiffres (`inputmode="numeric"`, `autocomplete="one-time-code"`, espaces tolérés), qui reçoit le focus ; « Utiliser un code de récupération » bascule vers un champ de code de récupération (minuscules et absence de tiret tolérées), et inversement ; « Retour » revient au mot de passe et demande au serveur d'oublier la connexion en attente (`DELETE /api/auth/two-factor`, au mieux : le retour a lieu même si l'appel échoue ou hors ligne) ;
  - un code incomplet est redemandé sans appel au serveur (ses essais sont comptés) ; les erreurs sont annoncées (`role="alert"`) : code refusé, trop d'essais ;
  - `E_TWO_FACTOR_CHALLENGE_EXPIRED` (plus de 10 minutes) ramène à l'étape du mot de passe avec le message « La vérification a pris trop de temps » ;
  - le paramètre `redirect` est suivi après la seconde étape comme après une connexion simple. Pas de « se souvenir de cet appareil ».
- **Réglages, nouvelle section « Sécurité »** (`SecuritySection`), « Double authentification » :
  - désactivée : explication et « Activer » → mot de passe → QR code et clé de configuration en texte (copiable) → code → les 10 codes de récupération, affichés une seule fois, avec « Copier », « Télécharger (.txt) » (`calepin-notes-recovery-codes.txt`) et « Je les ai enregistrés » pour fermer. Quitter avant la confirmation du code n'active rien ;
  - activée : état, « Nouveaux codes de récupération » (mot de passe et code ou code de récupération ; la nouvelle liste est affichée une fois) et « Désactiver » (mot de passe et code ou code de récupération, dans une fenêtre qui annonce la conséquence) ;
  - tant qu'une requête est en cours, la fenêtre ne peut pas être fermée (Échap ignoré, « Annuler » désactivé) : sa réponse peut contenir les codes, donnés une seule fois ; une fois les codes affichés, seule l'action « Je les ai enregistrés » la ferme ;
  - activation expirée (`E_TWO_FACTOR_SETUP_EXPIRED`, plus de 15 minutes entre le mot de passe et le code) : retour à l'étape du mot de passe avec le message « La configuration a pris trop de temps et a expiré » ; le QR code périmé disparaît ;
  - un mot de passe faux y est dit « Mot de passe incorrect » ;
  - hors ligne, la section garde l'état connu et remplace ses actions par « Indisponible hors ligne » ;
  - après chaque changement, le profil du store d'authentification est mis à jour tout de suite puis relu sur le serveur (`setTwoFactorEnabled`) ; un refus 409 (`E_TWO_FACTOR_ALREADY_ENABLED`, `E_TWO_FACTOR_NOT_ENABLED`) corrige l'état affiché.
- **QR code** dessiné dans le navigateur à partir de `otpauthUrl` avec le paquet `qrcode` (rien n'est envoyé à un service) : SVG noir sur blanc avec sa zone de silence de 4 modules, quel que soit le thème, avec un libellé (`role="img"`) ; la clé affichée à côté en est l'équivalent textuel. Chargé à la demande (`LazyTwoFactorQrCode`) : un chunk à part d'environ 25 ko (9,5 ko compressé), hors du chunk principal.
- **Secrets** : la clé, l'adresse `otpauth://` et les codes de récupération ne vivent que dans la mémoire de la fenêtre qui les affiche et sont oubliés à sa fermeture ; ils ne sont écrits ni dans Dexie, ni dans `localStorage`, ni dans l'URL, ni dans un journal. Le profil mis en cache ne contient que `twoFactorEnabled` (absent d'un ancien cache : `false`).
- **Store d'authentification** : `login` répond `'signed-in'` ou `'two-factor'` ; `completeTwoFactor(email, { code | recoveryCode })` ; `cancelTwoFactor()` (ne lève jamais) ; `setTwoFactorEnabled(enabled)`.
- **Client API** : `authApi.login` (utilisateur ou demande de seconde étape), `authApi.verifyTwoFactor`, `authApi.cancelTwoFactor`, `twoFactorApi` (`setup`, `confirm`, `regenerateRecoveryCodes`, `disable`) ; messages des cinq codes d'erreur `E_TWO_FACTOR_*` en français et en anglais.
- **Composants de base** : `BaseTextField` accepte `inputmode` et expose `focus()` (catalogue `/design-system` complété) ; `BaseDialog` accepte `locked` (`useModalDialog` : `isLocked`), qui refuse Échap et réaffiche la fenêtre si le navigateur l'a fermée malgré tout.
- Le message d'échec de copie devient générique (« Copie impossible ») : il sert aussi à la clé et aux codes de récupération.
- **Tests** : Vitest pour chaque composant, composable, helper, fonction d'API et changement du store ; parcours Playwright `web/e2e/two_factor.spec.ts` avec de vrais codes TOTP calculés depuis la clé affichée (`otplib`, dépendance de développement), contrôles axe sur la seconde étape et les fenêtres des réglages. Le contrôle axe commun est extrait dans `web/e2e/axe.ts`.

### Fichiers créés

- `web/src/api/two_factor.ts`
- `web/src/helpers/two_factor.ts`, `web/src/helpers/qr_code.ts`
- `web/src/composables/useTwoFactorCode.ts`, `useTwoFactorSettings.ts`, `useOnline.ts`
- `web/src/components/auth/TwoFactorStep.vue`, `TwoFactorCodeField.vue`
- `web/src/components/settings/security/SecuritySection.vue`, `TwoFactorSetupDialog.vue`, `TwoFactorProtectedDialog.vue`, `RecoveryCodesPanel.vue`, `TwoFactorQrCode.vue`
- `web/e2e/two_factor.spec.ts`, `web/e2e/totp.ts`, `web/e2e/axe.ts`
- les fichiers de test miroirs (`*.spec.ts`), dont `web/src/pages/auth/LoginPage.spec.ts` et `web/src/api/auth.spec.ts`
