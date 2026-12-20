# 2026-12-19

## Site de présentation (#252)

- Nouveau workspace `site/` : site statique Astro d'une page, en français (`/`) et en anglais (`/en/`). Il propose « Télécharger pour macOS » et « Ouvrir la version web », présente les fonctionnalités et explique le premier lancement de l'application non signée. Il renvoie aussi vers les mentions légales servies par l'application.
- Textes dans `site/src/i18n/messages.ts`. Le nom du produit, les domaines et les couleurs viennent de `shared/src/brand.ts`, dont le thème Tailwind est généré par `site/build/brand_theme.ts`.
- `brand.ts` gagne trois champs :
  - `appDomain` (`app.calepin-notes.app`) : l'application passe sur ce sous-domaine, et l'application de bureau s'y connecte par défaut ;
  - `repository` ;
  - `desktopDownloadName` (`Calepin-Notes-macOS.dmg`).
  - `domain` désigne désormais le site.
- Production :
  - le site est construit dans l'image Docker (`/app/site`) ;
  - le service ponctuel `site` de `docker-compose.prod.yml` le copie dans le volume `site` ;
  - Caddy le sert sur `SITE_DOMAIN` (nouvelle variable, facultative) avec sa propre Content-Security-Policy, sans script ni style en ligne, et un cache permanent pour `/_astro/*`. Les en-têtes communs sont regroupés dans un snippet `security_headers`.
- Release : le `.dmg` est aussi publié sous le nom fixe `Calepin-Notes-macOS.dmg`, si bien que `releases/latest/download/Calepin-Notes-macOS.dmg` donne toujours la dernière version.
- Tests :
  - liens et textes du site, thème généré (Vitest) ;
  - nouveaux champs de la marque ;
  - nom fixe dans le workflow (`scripts/release.test.mjs`) ;
  - le smoke test Docker vérifie le site (pages fr/en, CSP, cache).
- Mise en route : enregistrements DNS pour les deux domaines, `APP_DOMAIN=app.…` et `SITE_DOMAIN=…` dans `.env.prod`, variable GitHub `APP_URL` mise à jour.
