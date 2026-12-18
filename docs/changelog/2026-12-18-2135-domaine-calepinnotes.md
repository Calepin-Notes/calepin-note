# 2026-12-18

## Domaine de production : calepinnotes.com

- `shared/src/brand.ts` : `domain` passe de `calepin-notes.app` à `calepinnotes.com`, et l'expéditeur par défaut à `no-reply@calepinnotes.com`.
- Effets : domaine affiché dans les pages légales (`{{domain}}`), serveur par défaut de l'application de bureau (`pnpm desktop:build` sans `VITE_SERVER_URL`).
- `desktopIdentifier` (`app.calepin-notes.desktop`) ne change pas : il nomme le dossier de données local de l'application de bureau.
- `server/.env.example` : exemple d'`APP_URL` de production mis à jour.
