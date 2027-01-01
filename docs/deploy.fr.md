# Installer Calepin Notes sur un serveur

Ce guide installe Calepin Notes sur un serveur Linux (un VPS) avec Docker, à votre nom de domaine, en HTTPS, avec de vrais e-mails et des sauvegardes chaque nuit. English version: [`deploy.md`](deploy.md).

> Réservé à l'exploitant du service officiel. Installer l'application sur un autre serveur n'est pas autorisé : voir [`LICENSE`](../LICENSE).

Tout se trouve dans `docker/` :

| Fichier | Rôle |
| --- | --- |
| `Dockerfile` | Image de production (API + application web), sans droits root. |
| `docker-compose.prod.yml` | Les services : `postgres`, `migrate`, `app`, `worker`, `caddy`. |
| `.env.prod.example` | Modèle des réglages, à copier en `.env.prod`. |
| `Caddyfile` | Proxy HTTPS (certificat Let's Encrypt automatique) et en-têtes de sécurité. |

Les commandes ci-dessous se lancent depuis la racine du dépôt. Pour les raccourcir, définissez cet alias dans votre shell :

```bash
alias dc='docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod'
```

## 1. Prérequis

- Un serveur Linux 64 bits joignable depuis Internet, avec 1 Go de mémoire au moins (2 Go conseillés pour construire l'image) et assez de disque pour les notes, les pièces jointes et 11 sauvegardes.
- Docker Engine avec le plugin Compose v2 (`docker compose version`). Suivez la documentation de Docker pour votre distribution.
- Les ports **80** et **443** (TCP, plus UDP pour HTTP/3) ouverts dans le pare-feu du serveur et celui de l'hébergeur. Le port 80 sert à obtenir le certificat puis redirige vers HTTPS.
- `git` pour récupérer le code.
- Un nom de domaine (ou sous-domaine) dont vous gérez la zone DNS.
- Un compte Resend (ou un autre fournisseur d'e-mails avec relais SMTP), voir [§ 5](#5-e-mails).

## 2. DNS

Créez, chez le gestionnaire de votre domaine, des enregistrements qui pointent vers le serveur :

- `A` : `notes.example.com` → adresse IPv4 du serveur ;
- `AAAA` : `notes.example.com` → adresse IPv6 du serveur, **seulement** si le serveur a une IPv6 joignable.

Le site de présentation (`site/`, avec le lien de téléchargement du `.dmg`) est servi par le même Caddy sur `SITE_DOMAIN`. Pour le publier, créez les mêmes enregistrements pour ce domaine aussi, et pour son `www.`, que Caddy redirige vers le domaine nu. L'instance officielle sert le site sur le domaine de la marque et l'application sur son sous-domaine `app.`. Sans `SITE_DOMAIN`, le site n'est servi que sur un nom local. Le site est en anglais sur `/` et en français sur `/fr/`, quelle que soit la langue du navigateur.

Vérifiez avant d'aller plus loin : `dig +short notes.example.com` doit renvoyer l'adresse du serveur. Caddy demande le certificat dès son démarrage ; si le DNS n'est pas encore propagé, il réessaie tout seul.

**Serveur sans IPv6** : ne publiez pas d'`AAAA` et mettez `DOCKER_IPV6=false` dans `.env.prod`. Avec IPv6, laissez `DOCKER_IPV6=true` (défaut) : c'est ce qui permet à l'application de voir la vraie adresse des clients IPv6.

## 3. Premier lancement

```bash
git clone https://github.com/calepin-notes/calepin-note.git calepin
cd calepin
cp docker/.env.prod.example docker/.env.prod
chmod 600 docker/.env.prod
```

`docker/.env.prod` contient vos secrets : il n'est jamais commité (il est ignoré par git) et ne doit pas sortir du serveur. Remplissez-le :

- `APP_DOMAIN` : le domaine de l'application, sans `https://`.
- `SITE_DOMAIN` (facultatif) : le domaine du site de présentation, sans `https://`.
- `DB_PASSWORD` : un mot de passe long et aléatoire, par exemple la sortie de `openssl rand -hex 32`. La base est créée avec lui au premier démarrage ; le changer ensuite dans ce fichier ne change pas celui de la base.
- La partie e-mail (voir [§ 5](#5-e-mails)).
- `APP_KEY` : générée par l'application elle-même :

```bash
dc build
dc run --rm --no-deps app node ace generate:key --show
```

Copiez la valeur affichée dans `APP_KEY=`. Gardez-la aussi dans votre gestionnaire de mots de passe : elle chiffre les sessions et les secrets de double authentification. La perdre ou la changer déconnecte tout le monde et rend la double authentification inutilisable (il reste les codes de récupération et `node ace two-factor:disable <email>`).

**Valeur contenant un `$`** : Docker Compose remplace `$…` dans `.env.prod`. Mettez une telle valeur entre apostrophes : `SMTP_PASSWORD='a$b'`.

**Mentions légales** : avant d'ouvrir le service, vérifiez `web/src/legal/fr/notice.md` et `web/src/legal/en/notice.md` : identité et contact de l'éditeur, hébergeur. Si vous activez les copies hors site (voir [§ 7](#7-sauvegardes)), ajoutez-y le fournisseur de stockage et son pays, et mentionnez cette copie dans `privacy.md` (destinataires et durées de conservation). Ces pages sont intégrées à l'image : après chaque modification, reconstruisez-la (`dc up -d --build`). Les conditions d'utilisation et la politique de confidentialité décrivent un hébergement chez Hostinger en France et des e-mails envoyés par Resend : adaptez-les si votre installation diffère.

Puis démarrez tout :

```bash
dc up -d --build
dc ps
```

Au démarrage, `migrate` applique les migrations de la base puis s'arrête (état `exited (0)`, c'est normal). `app` ne démarre qu'après lui, `caddy` qu'une fois `app` en bonne santé. Ouvrez ensuite `https://notes.example.com`.

En cas de souci : `dc logs -f caddy` (certificat), `dc logs -f app`, `dc logs migrate`. L'application répond aussi à `https://notes.example.com/health`.

## 4. Premier compte

L'inscription est ouverte (`REGISTRATION_OPEN=true`) : créez votre compte depuis la page d'accueil, puis cliquez le lien reçu par e-mail. Ce premier e-mail confirme aussi que l'envoi fonctionne.

Pour un usage personnel ou familial, une fois les comptes créés, fermez l'inscription : `REGISTRATION_OPEN=false` dans `.env.prod`, puis `dc up -d`. Les inscriptions restent de toute façon limitées par adresse IP (`REGISTRATION_LIMIT_PER_HOUR`).

## 5. E-mails

L'application envoie des e-mails (vérification d'adresse, mot de passe oublié, changement d'adresse) par le relais SMTP de Resend, sur le port 587 avec STARTTLS. Dans Resend, vérifiez votre domaine d'envoi (ci-dessous) et créez une clé d'API limitée à l'envoi, puis dans `.env.prod` :

```dotenv
MAIL_MAILER=smtp
SMTP_HOST=smtp.resend.com
SMTP_PORT=587
SMTP_USERNAME=resend
SMTP_PASSWORD=<clé d'API Resend>
MAIL_FROM_ADDRESS=notes@example.com
# MAIL_FROM_NAME=Calepin Notes
```

Vérifiez ces valeurs dans la documentation SMTP de Resend, elles peuvent changer. Tout autre fournisseur avec un relais SMTP sur le port 587 se règle de la même façon. L'application sait aussi passer par l'API de Resend (`MAIL_MAILER=resend` et `RESEND_API_KEY`) ; ce guide s'en tient au SMTP, qui permet de changer de fournisseur sans toucher au reste.

**Domaine d'envoi (SPF, DKIM)** : `MAIL_FROM_ADDRESS` doit être sur un domaine que le fournisseur a vérifié, sinon les e-mails sont refusés ou finissent en spam. Ajoutez dans votre DNS **les enregistrements que le fournisseur affiche** pour ce domaine :

- **SPF** (`TXT`) : autorise ses serveurs à envoyer pour le domaine. Un domaine n'a qu'un seul enregistrement SPF : s'il en a déjà un, ajoutez-y l'`include:` du fournisseur au lieu d'en créer un second.
- **DKIM** (`TXT` ou `CNAME`) : la clé qui signe les e-mails.
- **DMARC** (`TXT` sur `_dmarc.`), recommandé : par exemple `v=DMARC1; p=none;` pour commencer.

Attendez que le fournisseur affiche le domaine comme vérifié, puis testez avec « Mot de passe oublié ».

## 6. Tâches planifiées et worker

Le service `worker` (`node ace queue:work`) exécute les tâches de fond, chaque nuit, heure de Paris :

| Heure | Tâche |
| --- | --- |
| 2 h 30 | Sauvegarde (base + pièces jointes), rotation, copie hors du serveur |
| 3 h 00 | Vérification des offres payantes auprès de Stripe (rien sans les variables `STRIPE_*`) |
| 3 h 15 | Purge des résultats de synchronisation anciens |
| 3 h 30 | Purge de l'activité des agents au-delà de la rétention |
| 3 h 45 | Effacement des comptes supprimés depuis plus de 30 jours |
| 4 h 00 | Purge des images qu'aucune note ne cite depuis 30 jours, et des fichiers orphelins |

Une tâche manquée pendant que le worker était arrêté est lancée une fois à son redémarrage. Pour vérifier : `dc exec worker node ace queue:scheduler:list` et `dc logs worker`. Une tâche en échec n'est pas relancée et reste visible 30 jours dans la table `queue_jobs`.

## 7. Sauvegardes

Chaque nuit, le worker écrit dans le volume Docker `backups` un dossier par sauvegarde (`database.dump`, au format `pg_dump -Fc`, et `attachments.tar.gz`). Il garde les 7 dernières et la dernière de chacun des 4 derniers dimanches.

```bash
dc exec worker node ace backup:run    # sauvegarde à la main
dc exec worker node ace backup:list   # locales et, si configurées, hors du serveur
```

Les volumes sont sur le disque du serveur (`docker volume inspect calepin-notes_backups` donne le chemin) : une panne du serveur les emporte avec lui. **Activez la copie hors du serveur.**

### Copie hors du serveur (S3, chiffrée)

Le worker copie chaque nouvelle sauvegarde avec rclone vers le remote nommé par `BACKUP_RCLONE_REMOTE`, et y supprime par leur nom celles que la rotation retire. Ce n'est jamais un miroir : une sauvegarde locale perdue par erreur n'efface rien à distance.

Les remotes se définissent par des variables `RCLONE_CONFIG_<NOM>_*` dans `.env.prod`. Exemple : un bucket compatible S3 (Scaleway, OVHcloud, Backblaze B2, Cloudflare R2, AWS…), chiffré par un remote `crypt` posé dessus, pour que l'hébergeur du bucket ne lise pas vos notes :

1. Créez un bucket et une clé d'accès limitée à ce bucket chez le fournisseur.
2. Choisissez deux mots de passe longs (chiffrement et sel) et **gardez-les hors du serveur** : sans eux, les copies sont illisibles.
3. Obscurcissez-les au format attendu par rclone :

   ```bash
   dc run --rm --no-deps worker rclone obscure 'premier-mot-de-passe'
   dc run --rm --no-deps worker rclone obscure 'second-mot-de-passe'
   ```

4. Décommentez et remplissez dans `.env.prod` :

   ```dotenv
   BACKUP_RCLONE_REMOTE=offsite:
   RCLONE_CONFIG_BUCKET_TYPE=s3
   RCLONE_CONFIG_BUCKET_PROVIDER=Scaleway
   RCLONE_CONFIG_BUCKET_ENDPOINT=https://s3.fr-par.scw.cloud
   RCLONE_CONFIG_BUCKET_REGION=fr-par
   RCLONE_CONFIG_BUCKET_ACCESS_KEY_ID=…
   RCLONE_CONFIG_BUCKET_SECRET_ACCESS_KEY=…
   RCLONE_CONFIG_OFFSITE_TYPE=crypt
   RCLONE_CONFIG_OFFSITE_REMOTE=bucket:mon-bucket/calepin
   RCLONE_CONFIG_OFFSITE_PASSWORD=<sortie de rclone obscure>
   RCLONE_CONFIG_OFFSITE_PASSWORD2=<sortie de rclone obscure>
   ```

   `PROVIDER` prend le nom du fournisseur quand rclone le connaît (`Scaleway`, `AWS`, `Cloudflare`…), sinon `Other` (voir la documentation S3 de rclone).

5. Appliquez et testez : `dc up -d`, puis `dc exec worker node ace backup:run` doit afficher « … created and copied off-site », et `backup:list` lister la sauvegarde hors du serveur.

### Restaurer

La restauration remplace **toute** la base et **toutes** les pièces jointes. Les deux archives sont vérifiées avant d'effacer quoi que ce soit.

```bash
dc exec worker node ace backup:list
dc stop app worker
dc run --rm worker node ace backup:restore <nom> --force
dc up -d
```

Ajoutez `--from-remote` pour une sauvegarde qui n'existe plus que hors du serveur (serveur neuf, par exemple : installez comme au [§ 3](#3-premier-lancement) avec le même `.env.prod`, dont la même `APP_KEY`, puis restaurez).

**Faites un essai de restauration** de temps en temps, par exemple tous les trois mois, sur un second serveur ou une machine de test : une sauvegarde jamais restaurée n'est pas une sauvegarde.

## 8. Mettre à jour

**Avec une release** (recommandé) : `pnpm release` pose un tag de version. GitHub construit l'image, puis la déploie ici en SSH avec sauvegarde préalable et contrôle de santé. Mise en place une seule fois et retour en arrière : [`release.fr.md`](release.fr.md).

**À la main**, avec une image construite sur le serveur (sans `CALEPIN_IMAGE` dans `.env.prod`) :

```bash
dc exec worker node ace backup:run
git pull
dc up -d --build
dc up -d --no-deps --force-recreate caddy   # relit docker/Caddyfile
```

Une image construite ainsi n'a pas de numéro de version : l'application n'annonce pas ses nouveautés après la mise à jour. Pour l'annoncer, donnez-le : `APP_VERSION=0.4.0 dc up -d --build`.

Une fois passé aux releases, le clone suit les tags (`git checkout` détaché) : `git pull` ne s'applique plus, utilisez `scripts/deploy.sh` (voir [`release.fr.md`](release.fr.md) § 4).

Les migrations s'appliquent toutes seules (service `migrate`) avant le redémarrage de l'application. Si la mise à jour change la version de `@adonisjs/queue` (voir le changelog), mettez aussi à jour ses tables : `dc stop worker`, puis `dc run --rm worker node ace queue:migrate --force`, puis `dc up -d`.

Faire le ménage des anciennes images de temps en temps : `docker image prune`.

**Versions des images** : `postgres`, `caddy` et l'image Node.js de base sont figées dans `docker-compose.prod.yml` et `Dockerfile`. Elles avancent avec les mises à jour du dépôt. Ne changez jamais la version **majeure** de PostgreSQL (18) en place : la base ne démarrerait plus ; il faut sauvegarder, recréer le volume et restaurer.

## 9. Application de bureau (macOS)

L'application de bureau est compilée pour un seul serveur. Sur un Mac, depuis la racine du dépôt (prérequis dans [`desktop/README.md`](../desktop/README.md)) :

```bash
VITE_SERVER_URL=https://notes.example.com pnpm desktop:build
```

Le `.dmg` est écrit dans `desktop/src-tauri/target/release/bundle/dmg/`. Il n'est pas encore signé ni notarisé : un `.dmg` téléchargé est bloqué par Gatekeeper au premier lancement (procédure dans `desktop/README.md`). Publication d'une version et procédure d'installation pour les testeurs : [`desktop-release.fr.md`](desktop-release.fr.md).

## 10. Réglages avancés et points d'attention

- **Assistant IA vers un service à vous** : les fournisseurs proposés par nom sont autorisés par la politique de sécurité (CSP). Pour un service compatible OpenAI à votre propre adresse, ajoutez son origine à `CSP_CONNECT_EXTRA` (plusieurs séparées par des virgules, sans chemin). Les applications installées (PWA) gardent la politique de leur page en cache jusqu'à la prochaine version de l'application.
- **Adresse des clients** : l'application ne croit `X-Forwarded-For` que venant du réseau Docker de la pile (Caddy). Si `172.30.0.0/24` ou `fd5c:a1e9:0:1::/64` entrent en conflit avec un réseau du serveur, changez `DOCKER_SUBNET` / `DOCKER_SUBNET_V6`. Après l'installation, vérifiez qu'un client IPv6 et un client IPv4 sont vus avec leur propre adresse : depuis chacun, tentez une connexion (même avec un mauvais mot de passe), puis listez les compteurs de limite de débit, qui portent l'adresse vue par l'application : `dc exec postgres psql -U calepin calepin -c "select key from rate_limits"`. Si les clients IPv6 apparaissent tous sous l'adresse de la passerelle Docker, ils partagent un même compteur : vérifiez que `DOCKER_IPV6` n'est pas à `false`.
- **Limites de débit** : `AUTH_LIMIT_PER_MINUTE`, `EMAILS_LIMIT_PER_15_MINUTES`, `TWO_FACTOR_LIMIT_PER_MINUTE`, `REGISTRATION_LIMIT_PER_HOUR` (voir `server/.env.example`).
- **Plusieurs instances de l'application** : réglez `APP_REPLICAS` (par exemple `2`) dans `.env.prod`, puis `dc up -d`. Caddy répartit les requêtes entre les conteneurs `app`. Les sessions, les compteurs de limite de débit et les signaux temps réel passent par PostgreSQL (`TRANSMIT_TRANSPORT=postgres`, déjà dans l'exemple), sans autre service. Avec `TRANSMIT_TRANSPORT=memory`, gardez une seule instance : les signaux d'une instance n'atteindraient pas les autres.
- **Opérations utiles** : `dc exec app node ace two-factor:disable <email>` (compte bloqué par la double authentification), `dc exec postgres psql -U calepin calepin` (accès à la base).
