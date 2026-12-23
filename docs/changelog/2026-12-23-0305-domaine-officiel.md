# 2026-12-23

## Domaine officiel : calepinnotes.com

Le fichier de marque contenait encore `calepin-notes.app`, qui n'est pas le domaine du produit.

- `shared/src/brand.ts` : `domain` passe à `calepinnotes.com` (site de présentation), `appDomain` à `app.calepinnotes.com` (application, et serveur par défaut de l'application de bureau), et l'expéditeur par défaut des e-mails à `no-reply@calepinnotes.com`.
- `desktopIdentifier` (`app.calepin-notes.desktop`) ne change pas : il nomme le dossier de données des applications déjà installées.
- Exemples d'adresses mis à jour dans `docs/release.md`, `docs/release.en.md` et `server/.env.example`.
- Test : `shared/src/brand.spec.ts` vérifie le domaine et l'adresse de l'expéditeur.
- Sur le serveur : `APP_DOMAIN=app.calepinnotes.com`, `SITE_DOMAIN=calepinnotes.com`, et des entrées DNS pour le domaine, `www.` et `app.`.
