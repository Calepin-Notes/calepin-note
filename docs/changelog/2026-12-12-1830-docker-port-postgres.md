# 2026-12-12

## Correctif : port PostgreSQL de `docker/docker-compose.yml`

Le commit fe9b2ed redirigeait le port hôte 5434 vers le port 5438 du conteneur et réglait `DB_PORT: 5438` pour le service `app`. L'image PostgreSQL écoute sur 5432 : la base était injoignable depuis l'hôte comme depuis `app`.

- Retour à `${POSTGRES_HOST_PORT:-5434}:5432` pour le service `postgres`.
- Retour à `DB_PORT: 5432` pour le service `app`.

Fichier modifié : `docker/docker-compose.yml`.
