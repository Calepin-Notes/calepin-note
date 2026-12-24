# 2026-12-24

## Le déploiement applique le Caddyfile de la version

Après la v0.3.0, le site renvoyait une page vide (404) aux navigateurs sans français : le proxy appliquait encore les anciennes règles, qui les redirigeaient vers `/en/`, supprimé entre-temps. Le déploiement était pourtant vert.

- `scripts/deploy.sh` recrée le conteneur `caddy` une fois la pile saine. Docker Compose ne le fait pas quand seul le contenu du `Caddyfile` change. Chaque déploiement coupe donc l'application et le site quelques secondes. Un Caddy qui ne démarre pas fait échouer le déploiement. Si `caddy` ne tournait pas dans la pile (serveur avec son propre proxy), il n'est pas créé et le script le signale : les règles de ce proxy se mettent à jour à la main.
- `scripts/check-site.sh <url>` (nouveau) demande la page d'accueil comme un navigateur anglais puis français, suit les redirections et exige une page HTML.
- `.github/workflows/release.yml` lance ce contrôle après `/health`, sur le `SITE_DOMAIN` lu dans `docker/.env.prod` du serveur. Sans `SITE_DOMAIN`, il est sauté. Aucun réglage à ajouter sur GitHub.
- Mise à jour à la main (`docs/deploy.md`) : une commande de plus pour recréer Caddy.
- Tests : `scripts/deploy.test.mjs`, `scripts/check-site.test.mjs`.
