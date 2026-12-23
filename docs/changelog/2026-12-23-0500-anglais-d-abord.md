# 2026-12-23

## L'anglais d'abord, sur le site et dans l'application

Le site et l'application s'ouvrent en anglais pour tout le monde, quelle que soit la langue du navigateur ou du système. Le français se choisit.

- Site : l'anglais est sur `/`, le français sur `/fr/` ; `x-default` désigne l'anglais. `docker/Caddyfile` ne regarde plus `Accept-Language` ; les anciennes adresses `/en/` et `/?lang=fr` sont redirigées (301) vers `/` et `/fr/`.
- Application : la langue affichée est gardée sur l'appareil (`localStorage`, clé `app.locale`, `web/src/helpers/locale.ts`) et reprise à l'ouverture suivante, même déconnecté ; sans choix, l'anglais. `<html lang>` est juste dès le chargement.
- Les comptes existants gardent leur langue. Un nouveau compte prend la langue affichée à l'inscription, e-mails compris.
- `web/src/api/client.ts` envoie la langue affichée dans `Accept-Language` : les messages du serveur ne suivent plus celle du navigateur.
- `shared/src/entities.ts` : `locales` liste l'anglais en premier, donc les menus de langue aussi.
- Application de bureau : le menu de la barre système démarre en anglais, puis suit l'application ; dépendance `sys-locale` retirée.
- Tests : `web/src/helpers/locale.spec.ts`, `web/src/i18n/index.spec.ts`, `web/src/api/client.spec.ts`, parcours Playwright dans `auth.spec.ts` et `share.spec.ts`, contrôles du site dans `scripts/docker-smoke.mjs`.
