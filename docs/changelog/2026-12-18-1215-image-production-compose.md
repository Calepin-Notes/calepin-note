# 2026-12-18

## Déploiement : image de production, compose, `/health` et proxy de confiance (#217, phase 16)

Première tranche de la phase 16 (SPEC §11.16, parapluie #222) : l'application tourne en production avec Docker, derrière Caddy, en HTTPS.

- **Image** `docker/Dockerfile`, en trois étapes sur `node:24-alpine` :
  - construction de `@calepin/shared`, du SPA (dans `server/public`) et du serveur ;
  - dépendances de production du seul serveur avec `pnpm deploy --prod` ;
  - image finale avec l'utilisateur `node` (non root), le dossier des pièces jointes `/data/attachments` (le volume est déclaré par le compose), et un `HEALTHCHECK` sur `/health`.
  - Les dépendances sont téléchargées depuis le seul lockfile (`pnpm fetch`) : une modification des sources garde cette couche en cache.
  - Images épinglées sur une version : `node:24.24-alpine`, `postgres:18.7-alpine`, `caddy:2.11-alpine`.
  - Derrière un proxy qui re-signe le TLS, son certificat se passe en secret de build facultatif (`--secret id=build_ca,src=…`), lu par `docker/with-build-ca.sh`.
  - `.dockerignore` : ni `node_modules`, ni builds locaux, ni `.env`, ni l'application de bureau dans le contexte.
- **`GET /health`** (et `HEAD`, pour les moniteurs de disponibilité) : `200 {"status":"ok"}` tant que la base répond, `503 {"status":"unavailable"}` sinon, `Cache-Control: no-store`. La réponse de la base est gardée 1 s et les appels simultanés partagent la même requête (`HealthService` en singleton, `providers/health_provider.ts`) : un afflux sur cette route publique coûte au plus une requête `SELECT 1` par seconde. Il est traité par un middleware serveur (`app/middleware/health_middleware.ts`) avant le routage : ni session, ni cookie, et une base en panne donne 503, jamais 500.
- **Proxy de confiance** (#9) : `trustProxy` lit `TRUSTED_PROXIES` (adresses, plages CIDR ou `loopback`, `linklocal`, `uniquelocal`, séparées par des virgules ; par défaut `loopback`, comme AdonisJS). Le compose de production place la pile sur un réseau Docker à plage fixe (`DOCKER_SUBNET`, par défaut `172.30.0.0/24`) et ne fait confiance qu'à lui. Ce réseau a aussi IPv6 (`DOCKER_SUBNET_V6`, par défaut `fd5c:a1e9:0:1::/64`, coupé par `DOCKER_IPV6=false` sur un hôte sans IPv6) : sinon Docker relaie les connexions IPv6 de l'hôte depuis la passerelle du réseau, et tous les clients IPv6 partageraient une seule adresse, donc un seul compteur de limite. `request.ip()` lit `X-Forwarded-For` seulement depuis ce réseau : les limites par adresse IP ne partagent plus un seul compteur derrière Caddy.
- `keepAliveTimeout` du serveur HTTP à 65 s, au-dessus de la durée d'inactivité des connexions du proxy, pour éviter des 502.
- **Expéditeur des e-mails** : `MAIL_FROM_ADDRESS` et `MAIL_FROM_NAME` (facultatifs, par défaut ceux du fichier de marque) pour envoyer depuis son propre domaine.
- **`docker/docker-compose.prod.yml`** :
  - `postgres` (18-alpine, volume persistant, aucun port publié) ;
  - `migrate`, un service ponctuel qui lance `node ace migration:run --force` à chaque `up` ; l'application ne démarre qu'une fois les migrations réussies ;
  - `app` (volume persistant des pièces jointes) et `caddy` (ports 80 et 443, HTTPS automatique sur `APP_DOMAIN`, configuration complétée par la tranche suivante, #218) ;
  - `init: true` : Node.js ne tourne pas en PID 1.
  - `APP_URL` vaut `https://APP_DOMAIN` ; `NODE_ENV=production`, `HOST`, `PORT` et `ATTACHMENTS_DIR` viennent de l'image.
- **`docker/.env.prod.example`**, documenté et sans secret : domaine, `APP_KEY` (commande pour la générer), base, SMTP générique, expéditeur (le nom affiché reste celui du produit par défaut), sessions et limites en base (cookies `Secure` en production), inscription ouverte, plages du réseau Docker, et la consigne de mettre entre apostrophes simples une valeur qui contient `$` (Compose l'interpréterait). La copie `docker/.env.prod` reste hors du dépôt. Guide d'installation à venir (#221).

Vérifications :
- Japa : `/health` (200, `HEAD`, 503 avec un `HealthService` remplacé, aucun cookie, POST non traité), `HealthService` contre PostgreSQL, `trustProxy` (adresse transmise par un proxy de confiance lue, ignorée sinon, par défaut et avec la plage du compose), expéditeur des e-mails (type `MailSender` dans `app/types/mail.ts`).
- `scripts/deploy_env.test.mjs` (dans `pnpm test`) : toute variable requise par `server/start/env.ts` est posée par `.env.prod.example`, le compose ou l'image ; l'exemple ne déclare que des variables connues et ne contient aucun secret ; `TRUSTED_PROXIES` du compose liste exactement les plages IPv4 et IPv6 de son réseau, IPv6 activé par défaut.
- `pnpm test:docker` (`scripts/docker-smoke.mjs`) : construit l'image, démarre la pile de production avec des réglages jetables, vérifie `/health` et le SPA en HTTPS via Caddy, l'API (401), la redirection HTTP vers HTTPS, IPv6 (réseau avec IPv6, `/health` sur `[::1]`) et la lecture de `X-Forwarded-For` (la limite par IP atteinte via Caddy ne bloque pas une requête du conteneur Caddy lui-même), puis supprime tout. Chaque requête échoue après 10 s sans réponse. La conservation de l'adresse source d'un vrai client IPv6 ne se vérifie pas en local (une connexion sur la boucle locale passe toujours par le relais de Docker) : elle reste à constater sur le serveur. Nouveau job CI `docker`, en parallèle des autres.
