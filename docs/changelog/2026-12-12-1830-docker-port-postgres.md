# 2026-12-12

## Correctif : port PostgreSQL local passé à 5438

Le commit fe9b2ed visait à exposer PostgreSQL sur le port 5438 en local, mais modifiait le port **du conteneur** (`5434:5438`, `DB_PORT: 5438` pour `app`). L'image PostgreSQL écoute sur 5432 : la base était injoignable depuis l'hôte comme depuis `app`.

- `docker/docker-compose.yml` : `${POSTGRES_HOST_PORT:-5438}:5432` (port hôte 5438, port conteneur 5432) ; `app` revient à `DB_PORT: 5432` (réseau Docker interne).
- `server/.env.example` : `DB_PORT=5438`.
- `.github/workflows/ci.yml` : service PostgreSQL publié sur `5438:5432`, aligné sur `.env.example` que la CI copie.
- `scripts/setup.mjs` et `CLAUDE.md` : mention du port 5438.

Pour un `server/.env` existant, mettre `DB_PORT=5438`.
