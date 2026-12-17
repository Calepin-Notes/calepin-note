# 2026-12-18

## Déploiement : image de production, compose, `/health` et proxy de confiance (#217, phase 16)

Première tranche de la phase 16 (SPEC §11.16, parapluie #222) : l'application tourne en production avec Docker, derrière Caddy, en HTTPS.

- **Image** `docker/Dockerfile`, en trois étapes sur `node:24-alpine` :
  - construction de `@calepin/shared`, du SPA (dans `server/public`) et du serveur ;
  - dépendances de production du seul serveur avec `pnpm deploy --prod` ;
  - image finale avec l'utilisateur `node` (non root), le dossier des pièces jointes `/data/attachments` en volume, et un `HEALTHCHECK` sur `/health`.
  - Derrière un proxy qui re-signe le TLS, son certificat se passe en secret de build facultatif (`--secret id=build_ca,src=…`).
  - `.dockerignore` : ni `node_modules`, ni builds locaux, ni `.env`, ni l'application de bureau dans le contexte.
- **`GET /health`** : `200 {"status":"ok"}` tant que la base répond, `503 {"status":"unavailable"}` sinon, `Cache-Control: no-store`. Il est traité par un middleware serveur (`app/middleware/health_middleware.ts`) avant le routage : ni session, ni cookie, et une base en panne donne 503, jamais 500.
- **Proxy de confiance** (#9) : `trustProxy` lit `TRUSTED_PROXIES` (adresses, plages CIDR ou `loopback`, `linklocal`, `uniquelocal`, séparées par des virgules ; par défaut `loopback,uniquelocal`, les réseaux Docker). `request.ip()` lit `X-Forwarded-For` seulement depuis un proxy de confiance : les limites par adresse IP ne partagent plus un seul compteur derrière Caddy.
- `keepAliveTimeout` du serveur HTTP à 65 s, au-dessus de la durée d'inactivité des connexions du proxy, pour éviter des 502.
- **Expéditeur des e-mails** : `MAIL_FROM_ADDRESS` et `MAIL_FROM_NAME` (facultatifs, par défaut ceux du fichier de marque) pour envoyer depuis son propre domaine.
- **`docker/docker-compose.prod.yml`** :
  - `postgres` (18-alpine, volume persistant, aucun port publié) ;
  - `migrate`, un service ponctuel qui lance `node ace migration:run --force` à chaque `up` ; l'application ne démarre qu'une fois les migrations réussies ;
  - `app` (volume persistant des pièces jointes) et `caddy` (ports 80 et 443, HTTPS automatique sur `APP_DOMAIN`, configuration complétée par la tranche suivante, #218) ;
  - `init: true` : Node.js ne tourne pas en PID 1.
  - `APP_URL` vaut `https://APP_DOMAIN`.
- **`docker/.env.prod.example`**, documenté et sans secret : domaine, `APP_KEY` (commande pour la générer), base, SMTP générique, expéditeur, sessions et limites en base, inscription ouverte, proxys de confiance. La copie `docker/.env.prod` reste hors du dépôt.

Vérifications :
- Japa : `/health` (200, 503 avec un `HealthService` remplacé, aucun cookie, POST non traité), `HealthService` contre PostgreSQL, `trustProxy` (adresse transmise par un proxy de confiance lue, ignorée sinon), expéditeur des e-mails.
- `scripts/deploy_env.test.mjs` (dans `pnpm test`) : toute variable requise par `server/start/env.ts` figure dans `.env.prod.example` ou est posée par le compose, l'exemple ne déclare que des variables connues et ne contient aucun secret.
- `pnpm test:docker` (`scripts/docker-smoke.mjs`) : construit l'image, démarre la pile de production avec des réglages jetables, vérifie `/health` et le SPA en HTTPS via Caddy, l'API (401) et la redirection HTTP vers HTTPS, puis supprime tout. Nouveau job CI `docker`, en parallèle des autres.
