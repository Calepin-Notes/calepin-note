# 2026-12-18

## Guide d'installation sur un serveur (#221)

Phase 16, tranche 5 (SPEC §11.16).

- `docs/deploy.md` (français) et `docs/deploy.en.md` (anglais) : prérequis (VPS, Docker, ports 80/443), DNS (A, AAAA seulement avec IPv6, sinon `DOCKER_IPV6=false`), premier lancement (`.env.prod`, `APP_KEY` par `node ace generate:key --show`, valeurs contenant un `$` entre apostrophes), premier compte puis fermeture de l'inscription, e-mails par le relais SMTP de Resend (SPF, DKIM, DMARC), tâches planifiées du worker, sauvegardes, copie S3 chiffrée par un remote rclone `crypt` (`rclone obscure`), restauration et essai de restauration régulier, mise à jour (sauvegarde, `git pull`, `up -d --build`, `queue:migrate` après une mise à jour de `@adonisjs/queue`, version majeure de PostgreSQL), `.dmg` de bureau avec `VITE_SERVER_URL`, `CSP_CONNECT_EXTRA`, conflits de `DOCKER_SUBNET` et vérification des adresses IPv6 des clients.
- `README.md` : section « Installer sur un serveur » qui renvoie au guide ; la ligne sur `MAIL_MAILER` décrit le relais SMTP de Resend en production.
- `docker/.env.prod.example` : renvoi au guide, et hôte SMTP de Resend prérempli (`smtp.resend.com`), utilisateur (`resend`) et clé d'API indiqués en commentaire. `docker/docker-compose.prod.yml` renvoie aussi au guide.
