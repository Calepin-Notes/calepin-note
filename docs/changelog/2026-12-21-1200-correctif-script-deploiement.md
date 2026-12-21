# 2026-12-21

## Correctif : le script de déploiement ne se lançait plus

- `scripts/deploy.sh` : le `if` ajouté dans `compose()` pour prendre en compte `docker/docker-compose.local.yml` était refermé par `}` au lieu de `fi`. Le script s'arrêtait sur une erreur de syntaxe, donc tout déploiement par `pnpm release` échouait sur le serveur.
- Quand `docker/docker-compose.local.yml` existe sur le serveur (fichier ignoré par git), chaque appel `docker compose` du script l'ajoute après `docker/docker-compose.prod.yml`.
- Test : `scripts/deploy.test.mjs` vérifie que les quatre appels (état, sauvegarde, `pull`, `up`) incluent ce fichier quand il est présent.
