# 2026-12-18

## Plusieurs instances du serveur : signaux temps réel par PostgreSQL (#225)

- Nouveau transport `@boringnode/bus` sur PostgreSQL `LISTEN`/`NOTIFY` (`server/app/transports/postgres_transport.ts`), sans Redis. Transmit s'en sert pour relayer entre instances les diffusions et les abonnements.
  - Une connexion dédiée par instance écoute et publie.
  - Quand la connexion tombe, le transport se reconnecte avec un délai croissant, écoute de nouveau ses canaux, puis le bus republie les messages gardés pendant la coupure.
  - Un message de plus de 7999 octets, refusé par `NOTIFY`, est journalisé puis abandonné.
- Les fonctions pures (encodage, décodage, nom de canal, délai de reconnexion) sont dans `server/app/helpers/postgres_notify.ts`.
- Nouvelle variable `TRANSMIT_TRANSPORT` : `memory` par défaut, `postgres` dans `docker/.env.prod.example`.
- Nouvelle variable `APP_REPLICAS` (compose) : nombre de conteneurs `app`, 1 par défaut.
  - Caddy trouve ces conteneurs dans le DNS de Docker (`dynamic a`) et répartit les requêtes entre eux.
  - Les sessions et les compteurs de limitation sont déjà en base, donc partagés entre instances.
- Guide de déploiement (`docs/deploy.md`, `docs/deploy.en.md`, § 10) : plusieurs instances avec `APP_REPLICAS`, à la place de l'interdiction d'en lancer plusieurs.
- Le smoke Docker lance deux instances : une sonde ouvre le flux sur la première, s'abonne et pousse une modification par la seconde, puis vérifie que le signal arrive (`scripts/smoke_realtime_probe.mjs`).
- Tests :
  - unitaires des helpers ;
  - intégration du transport contre PostgreSQL : échange entre deux transports, message de l'émetteur ignoré, désabonnement, reconnexion après `pg_terminate_backend`, publication avant connexion, message trop gros, nom de canal trop long, fermeture pendant la connexion, `NOTIFY` étranger ignoré.
