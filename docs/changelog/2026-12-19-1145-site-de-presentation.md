# 2026-12-19

## Site de présentation (#252)

- Nouveau workspace `site/` : site statique Astro d'une page, en français (`/`) et en anglais (`/en/`). Il propose « Télécharger pour macOS » et « Ouvrir la version web », présente les fonctionnalités et explique le premier lancement de l'application non signée. Il renvoie aussi vers les mentions légales servies par l'application.
- La page raconte l'app par six mises en situation animées, chacune avec une maquette HTML de l'interface réelle (barre latérale, liste, éditeur, palette) :
  - écrire (source Markdown et rendu) ;
  - hors ligne (dans le train, « Hors ligne » puis « Synchronisé ») ;
  - agents IA (Claude Code appelle `create_note`, la note arrive dans la liste) ;
  - partout (Mac et téléphone) ;
  - clavier (⌘K et la palette de commandes) ;
  - partage par lien.
  Suivent « Et tout le reste », « Prêt en trois étapes », le téléchargement, une FAQ en `<details>` et un appel final.
- Animations en CSS seul (`site/src/styles/global.css`, couche `components`) :
  - apparition au défilement (`animation-timeline: view()`, là où le navigateur le permet) ; la fenêtre de l'accueil, visible dès l'ouverture, apparaît au chargement ;
  - chaque maquette tourne sur une horloge de 12 s (`.loop` : propriété enregistrée `--t`, en secondes, et `--fade` en fin de cycle) ; chaque élément part à son instant, fixé par une classe `[--at:…]`, et tous repartent ensemble à chaque cycle ;
  - avec « réduire les animations », l'horloge ne tourne pas : `--t` garde sa valeur initiale, au-delà du cycle, et chaque élément montre son état final.
- Garde-fous : `site/src/styles/global.spec.ts` (classes dans la couche `components`, horloge au repos après le cycle, instants avant la fin du cycle, aucun utilitaire Tailwind qui écraserait l'horloge sur un élément animé) ; `site/scripts/check_dist.mjs` échoue si une classe `[--at:…]` des pages n'a pas sa règle dans le CSS construit.
- Textes dans `site/src/i18n/messages.ts`, maquettes comprises. Le nom du produit, les domaines et les couleurs viennent de `shared/src/brand.ts`, dont le thème Tailwind est généré par `site/build/brand_theme.ts`.
- `brand.ts` gagne trois champs :
  - `appDomain` (`app.calepin-notes.app`) : l'application passe sur ce sous-domaine, et l'application de bureau s'y connecte par défaut ;
  - `repository` ;
  - `desktopDownloadName` (`Calepin-Notes-macOS.dmg`) ;
  - `desktopMinimumSystemVersion` (`12.0`), lu par la configuration Tauri et affiché sur le site.
  - `domain` désigne désormais le site ; les pages légales nomment `appDomain`.
- Production :
  - le site est construit dans l'image Docker (`/app/site`) ;
  - le service ponctuel `site` de `docker-compose.prod.yml` le publie dans le volume `site` avec `docker/publish-site.sh` : nouveau dossier, puis bascule du lien `current` en un seul renommage, sans moment où le site manque ;
  - Caddy sert `current` sur `SITE_DOMAIN` (nouvelle variable, facultative, commentée dans l'exemple) avec sa propre Content-Security-Policy, sans script ni style en ligne, et un cache permanent pour `/_astro/*`. Les en-têtes communs sont regroupés dans un snippet `security_headers` ;
  - `www.` redirige vers le domaine nu ;
  - un navigateur qui ne demande pas le français est envoyé de `/` vers `/en/` (`Vary: Accept-Language`) ; le lien « Français » de la page anglaise ajoute `?lang=fr` pour garder ce choix.
- Le build du site n'intègre aucun fichier en `data:` (`assetsInlineLimit: 0`), et `site/scripts/check_dist.mjs` le fait échouer si une page ou une feuille de style enfreint la CSP (script, style en ligne, URL `data:`).
- Release : le `.dmg` est aussi publié sous le nom fixe `Calepin-Notes-macOS.dmg`, si bien que `releases/latest/download/Calepin-Notes-macOS.dmg` donne toujours la dernière version.
- Tests :
  - liens et textes du site, thème généré, contrôle du build (Vitest) ;
  - publication atomique du site (`scripts/publish_site.test.mjs`) ;
  - nouveaux champs de la marque ;
  - nom fixe dans le workflow (`scripts/release.test.mjs`) ;
  - le smoke test Docker vérifie le site (pages fr/en, redirection selon la langue, `www.`, CSP, cache).
- Mise en route : enregistrements DNS pour le domaine, son `www.` et `app.`, `APP_DOMAIN=app.…` et `SITE_DOMAIN=…` dans `.env.prod`, variable GitHub `APP_URL` mise à jour.
