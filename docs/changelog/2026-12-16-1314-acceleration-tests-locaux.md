# 2026-12-16 — Suites de tests locales plus rapides

Outillage de tests, issue #188 : mesure des suites, puis suppression de la plus longue attente du parcours de bout en bout.

## Mesures (Mac 8 cœurs, machine au repos)

| Suite | Avant | Après |
| --- | --- | --- |
| `pnpm test:e2e` (201 tests, 4 workers) | 246 s | 218 s |
| Parcours double authentification seul | 84 s | 15 à 33 s |
| `pnpm test` (serveur et web en parallèle) | 78 s | inchangé |

Les 7 à 8 min et 10 min de l'issue venaient de plusieurs exécutions simultanées sur les mêmes ports (Postgres, serveur, aperçu Vite) : au repos, les suites sont bien plus courtes.

## Changements

- Nouvelle variable facultative `TWO_FACTOR_LIMIT_PER_MINUTE` (codes de double authentification par minute et par adresse IP, 10 par défaut) dans `server/start/env.ts`, `server/start/limiter.ts` et `server/.env.example`. Playwright (`web/playwright.config.ts`) et la CI (`.github/workflows/ci.yml`) la portent à 1000, comme les autres limites déjà relevées pour les tests de bout en bout.
- `web/e2e/two_factor.spec.ts` : plus de cadence de 8 requêtes par 61 s ; délai du test ramené de 240 s à 120 s.
- `web/e2e/totp.ts` : `freshTotpCode` prend le pas de temps suivant quand celui en cours a déjà servi, dans la tolérance de dérive d'horloge du serveur (± 1 pas), au lieu d'attendre jusqu'à 30 s. Option `spent: false` pour un code que le serveur refusera pour une autre raison.
- `server/tests/functional/attachments/attachments_api.spec.ts` : le refus d'un fichier de plus de 1 Mo (413) est réessayé (`retry(2)`) ; le serveur ferme la connexion dès l'en-tête `Content-Length`, le client voit parfois `write EPIPE`.

## Pistes mesurées et écartées

- Plus de workers et `fullyParallel` : plus lent (266 s), machine saturée, et `search.spec.ts` dépend de notes créées par des tests précédents du même fichier.
- Connexion par l'API plutôt que par le formulaire : 2,5 s gagnées sur 25 tests.
- Amorçage concurrent des 5 000 notes de `performance.spec.ts` : aucun gain, le serveur sérialise les mutations par propriétaire.
- Vider seulement les tables remplies entre les tests functional : aucun gain.
- Vitest `--no-isolate` (43 échecs) et pool `threads` (échecs intermittents de tests de timing) : écartés.
- Éviter les builds (`vite build` 3 s, `shared` 0,5 s) : gain négligeable.
