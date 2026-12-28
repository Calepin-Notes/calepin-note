# 2026-12-28 : le champ reprend le focus après un mot de passe refusé (#344)

- Après un refus, le focus revient dans le champ à corriger, son texte sélectionné : connexion, inscription, nouveau mot de passe, changement de mot de passe et d'adresse, activation et désactivation de la double authentification, suppression du compte.
- Une seule réponse, le composable `useAskAgain` (`web/src/composables/useAskAgain.ts`) : le champ nommé par le serveur, sinon celui que désigne le code d'erreur (adresse déjà prise…), sinon le mot de passe ou le code. Il remplace les versions écrites à la main de `DeleteAccountSection` et `TwoFactorProtectedDialog` ; `isPasswordRefused` disparaît.
- `BaseTextField` expose `focus()` et `askAgain()` (à la place de `select()`), dont se sert `TwoFactorCodeField`.
- Les formulaires des réglages effacent toujours le mot de passe actuel après un refus : le champ reprend le focus, vide.
