# 2026-12-17

## Tests e2e : limiteur de débit en mémoire

- `web/playwright.config.ts` : le serveur AdonisJS lancé par Playwright reçoit `LIMITER_STORE=memory`.
- Avant, ses compteurs allaient dans la table `rate_limits` de la base locale et y restaient d'un lancement à l'autre. Un lancement précédent, ou un `pnpm dev` aux limites par défaut, pouvait donc faire échouer les inscriptions du suivant en 429. On voyait alors des dizaines de tests rouges sur « Signed in as … » sans rapport avec le code.
- Les compteurs vivent maintenant le temps du serveur de test. Le serveur de développement et la production gardent le store `database`.
- Limite connue : un `pnpm dev` déjà lancé est réutilisé tel quel (`reuseExistingServer`), avec ses propres limites. Pour la suite e2e, arrêter `pnpm dev` d'abord.

## Test d'accessibilité instable

- `web/e2e/accessibility.spec.ts` : le `beforeAll` crée un compte par famille de thèmes, l'un après l'autre, avec un choix de thème pour chacun. Le délai par défaut d'un hook (30 s) ne suffisait pas quand les autres workers chargeaient la machine : le hook expirait et tout le fichier était sauté. Il dispose maintenant de 20 s par famille.
