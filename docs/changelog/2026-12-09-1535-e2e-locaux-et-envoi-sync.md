# 2026-12-09

## Synchronisation : une écriture faite pendant un cycle partait 30 s plus tard

- À la fin d'un cycle réussi, le moteur (`web/src/sync/engine.ts`) remplaçait l'envoi prévu 2 s après l'écriture par le cycle périodique. Il garde désormais l'échéance la plus proche.
- Test : `web/src/sync/engine_write_during_cycle.spec.ts`.

## Tests e2e : exécution en local

- `web/playwright.config.ts` ne fait plus passer le navigateur pour Windows : sur macOS, les raccourcis `Cmd` des tests étaient ignorés. Test : `web/e2e/platform.spec.ts`.
- La limite d'inscriptions par heure est relevée pour le serveur lancé par Playwright, comme en CI.
