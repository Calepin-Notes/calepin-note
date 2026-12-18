# 2026-12-19

## Release en un tag : image, déploiement et application de bureau (#248)

Un tag `vX.Y.Z` publie désormais tout. Il remplace le workflow manuel *Desktop release* et le `git pull && dc up -d --build` lancé sur le serveur.

- **`pnpm release <version|patch|minor|major>`** (`scripts/release.mjs`) pose un tag annoté sur la tête de `origin/main` et le pousse, après confirmation (`--yes` pour ne pas la demander). Il refuse :
  - un numéro qui n'est pas plus grand que le dernier tag `vX.Y.Z` ;
  - un tag qui existe déjà ;
  - des mentions légales qui contiennent encore des `[à compléter]` (`--skip-legal-check` pour un serveur pas encore ouvert).

  Aucun commit n'est créé : la version n'est écrite que dans le tag.
- **Workflow `.github/workflows/release.yml`**, déclenché par le push d'un tag `v*.*.*` :
  - `verify` : le tag doit pointer sur un commit de `main`. Les tests ne sont pas relancés.
  - `image` : construit l'image de production et la pousse sur `ghcr.io/calepin-notes/calepin-note` (tags `X.Y.Z`, `X.Y`, `latest`).
  - `deploy` : SSH vers le serveur (environnement `production`, secrets `DEPLOY_SSH_KEY` et `DEPLOY_KNOWN_HOSTS`, variables `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH`, `DEPLOY_PORT`), `git checkout` du tag, puis `scripts/deploy.sh`. Contrôle ensuite `APP_URL/health`.
  - `desktop` : construit le `.dmg` avec la version du tag, pour le serveur `APP_URL`.
  - `release` : publie la release GitHub avec le `.dmg` et des notes générées. Elle n'arrive qu'une fois le serveur à jour, et une relance remplace le fichier.
- **`scripts/deploy.sh <image> <version>`**, lancé sur le serveur :
  - fait une sauvegarde (`backup:run`) si le worker tourne, et s'arrête sans rien changer si `docker compose ps` échoue ;
  - télécharge la nouvelle image avant de l'inscrire dans `docker/.env.prod` : un `pull` raté laisse le serveur tel quel ;
  - écrit `CALEPIN_IMAGE` et `CALEPIN_IMAGE_TAG` dans une copie de `.env.prod` (même mode), qui remplace le fichier d'un seul renommage ;
  - lance `up -d --no-build --wait` (5 minutes au plus) et, en cas d'échec, affiche la commande de retour à la version précédente.
- **Environnement `production`** : la documentation recommande d'exiger une approbation (*Required reviewers*) et de limiter l'environnement aux tags `v*.*.*`.
- **`docker/docker-compose.prod.yml`** : l'image vient de `${CALEPIN_IMAGE:-calepin-notes}:${CALEPIN_IMAGE_TAG:-local}`. Un build sur le serveur reste possible.
- **Application de bureau** : `APP_VERSION` donne la version du build (`resolveAppVersion` dans `desktop/scripts/tauri_config.mjs`, trois nombres exigés). Sans elle, c'est la version de `desktop/package.json`.
- **Documentation** :
  - nouveaux guides `docs/release.md` et `docs/release.en.md` : mise en place une seule fois, publication, échecs, retour en arrière ;
  - `docs/deploy*.md` § 8, `docs/desktop-release*.md`, `README.md` et `desktop/README.md` mis à jour.
- **Tests** :
  - `scripts/release.test.mjs` : numéros de version, mentions légales, arguments, garde-fous du workflow ;
  - `scripts/deploy.test.mjs` : `deploy.sh` face à un faux `docker` ;
  - `deploy_env.test.mjs` et `desktop/scripts/tauri_config.test.mjs` complétés.
