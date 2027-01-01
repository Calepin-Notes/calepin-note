# Calepin Notes

*[English version](README.md)*

Application de prise de notes Markdown, hors ligne d'abord, sur ordinateur et téléphone, avec un serveur MCP pour les agents IA. Nom de travail, non validé juridiquement.

Spécification : [`SPEC.md`](SPEC.md). Identité visuelle : [`docs/brand-brief.md`](docs/brand-brief.md). Consignes pour les assistants IA : [`docs/ai-guidelines.md`](docs/ai-guidelines.md).

## Prérequis

- Node.js 24 ou plus récent, pnpm 12 (`corepack enable`)
- Docker (PostgreSQL 18 et Mailpit)

Versions retenues en phase 1 : AdonisJS 7.7, Lucid 22, VineJS 4, Japa 5, Vue 3.5, Vue Router 5, Pinia 4, vue-i18n 11, Vite 8, Tailwind CSS 4.3, Vitest 5, Playwright 1.65, TypeScript 6. Phase 2 : Dexie 4.4, uuid 14 (v7), fake-indexeddb 6 (tests).

## Démarrage local

```bash
pnpm dev:setup   # une seule fois (ou après un changement de dépendances ou de migrations)
pnpm dev
```

`pnpm dev:setup` vérifie Node et Docker, installe les dépendances, démarre PostgreSQL et Mailpit, crée `server/.env` avec sa clé, puis applique les migrations. Il peut être relancé sans risque : un `server/.env` existant n'est jamais écrasé. `pnpm dev:setup --seed` crée en plus les comptes de démonstration (`alice@example.test`, `bob@example.test`), à ne faire qu'une fois sur une base vide.

Procédure manuelle équivalente :

```bash
pnpm install
docker compose -f docker/docker-compose.yml up -d postgres mailpit
cp server/.env.example server/.env && pnpm --filter server exec node ace generate:key
pnpm --filter server exec node ace migration:run
pnpm dev
```

- Application : http://localhost:5173
- API : http://localhost:3333/api
- E-mails de développement (Mailpit) : http://localhost:8025

Tout lancer dans Docker : `docker compose -f docker/docker-compose.yml up --build`.

## Tests

```bash
pnpm lint && pnpm typecheck && pnpm test   # Japa (PostgreSQL), Vitest
pnpm test:e2e                             # Playwright
```

`pnpm test:e2e` lance quatre projets Playwright, tous sur des versions de production : `chromium` (l'application web, `vite build` puis `vite preview` sur le port 4173, `/api` relayé vers AdonisJS), `pwa` (la même version avec son service worker, pour les parcours hors ligne comme `web/e2e/offline.spec.ts`), `desktop` (la version de la SPA pour l'application de bureau, port 4174) et `site` (le site de présentation, port 4321).

## Hors ligne (PWA)

- **Installation** : depuis Chrome ou Edge, bouton « Installer » de la barre d'adresse ; sur Android, « Ajouter à l'écran d'accueil » ; sur iOS (Safari), « Partager » puis « Sur l'écran d'accueil ». Le service worker n'existe que dans la version de production (`pnpm build`), pas avec `pnpm dev`.
- **Ce qui marche sans réseau** : l'application se lance depuis le cache du service worker (HTML, JS, CSS, polices, grammaires Shiki, Mermaid, KaTeX) ; la mise en page ELK de Mermaid, 1,5 Mo utiles aux seuls diagrammes en `layout: elk`, est gardée dès sa première utilisation en ligne ; les notes viennent de la base locale de l'appareil. On peut créer, modifier, classer, prévisualiser et exporter ses notes ; les modifications attendent dans la file locale et partent à la synchronisation au retour du réseau. L'historique des révisions demande une connexion.
- **Mises à jour** : une nouvelle version n'est jamais appliquée en pleine saisie ; un bandeau « Nouvelle version disponible » propose de recharger.
- **Couleurs** : le manifeste n'a pas de champ standard pour le mode sombre ; il porte la paire claire (écran de démarrage, barre de titre à l'installation). La paire sombre est appliquée par la balise `<meta name="theme-color" media="(prefers-color-scheme: dark)">` de `index.html`.
- **Stockage persistant** : demandé au premier lancement ; le résultat, l'espace utilisé et le bouton « Exporter toutes les notes » sont dans **Réglages › Notes**, section « Stockage et hors ligne ».
- **Tester** : `pnpm test:e2e` (projet `pwa`) coupe le réseau, recharge l'application, crée et modifie une note, vérifie le rendu du code, des formules et des diagrammes, puis la synchronisation au retour du réseau.

## Application de bureau (macOS ; Windows et Linux en bêta)

La même application dans une fenêtre native (Tauri 2), installable depuis une image disque `.dmg` (macOS), un `-setup.exe` (Windows), un `.AppImage` ou un `.deb` (Linux). Elle s'ouvre sans réseau ; les notes restent sur l'ordinateur et se synchronisent avec le serveur pour lequel l'application a été construite.

```bash
pnpm desktop:dev                                            # fenêtre de développement, serveur local (pnpm dev à côté)
pnpm desktop:build                                          # .dmg pour le domaine de l'application (brand.appDomain)
VITE_SERVER_URL=http://localhost:3333 pnpm desktop:build    # .dmg pour un autre serveur
pnpm mobile:ios run                                         # prototype de l’app iPhone, sur un Mac (docs/ios-app.fr.md)
```

Prérequis sur le Mac : outils en ligne de commande Xcode (`xcode-select --install`) et Rust (rustup). Le `.dmg` est écrit dans `desktop/src-tauri/target/release/bundle/dmg/`. Une release (`pnpm release`, voir [`docs/release.fr.md`](docs/release.fr.md)) construit les installateurs des trois systèmes et les publie.

**Premier lancement d'un `.dmg` téléchargé** : l'application n'est pas encore signée par un compte Apple Developer, macOS la bloque donc une fois. Ouvrir l'application, fermer l'avertissement, puis aller dans **Réglages Système › Confidentialité et sécurité** et cliquer sur **« Ouvrir quand même »**. Si macOS la déclare « endommagée » : `xattr -dr com.apple.quarantine "/Applications/Calepin Notes.app"`.

**Mises à jour** : l'application installée se met à jour seule quand on la quitte (le paquet `.deb` affiche à la place un avis avec un lien de téléchargement), une fois la clé de signature en place ([`docs/release.fr.md`](docs/release.fr.md#clé-de-signature-des-mises-à-jour)). Un build local ne se met jamais à jour seul.

Détails et fonctionnement : [`desktop/README.md`](desktop/README.md).

## Site de présentation

`site/` est un site statique Astro, en anglais (`/`) et en français (`/fr/`), avec une page sur les agents IA (`/agents/`, `/fr/agents/`) : boutons de téléchargement (toujours les installateurs de la dernière release, sous les noms fixes de `brand.desktopDownloads`) et lien vers la version web. Les domaines, le nom du produit et les couleurs viennent de `shared/src/brand.ts` : le site est sur `brand.domain`, l'application sur `brand.appDomain`.

La section « Thèmes » recolore toute la page avec les thèmes de l'app, en clair ou en sombre, sans script : des boutons radio lus par la feuille de styles (`:has(…:checked)`), générée depuis `brand.ts` par `site/build/brand_theme.ts`. Le site s'ouvre toujours sur le thème Calepin clair, et le choix n'est pas gardé d'une page à l'autre.

La page sur les agents a le seul script du site : les boutons « Copier » des blocs de code (`site/src/scripts/copy_code.ts`), servi comme fichier du site. La Content-Security-Policy n'autorise rien d'autre (`script-src 'self'`) et `site/scripts/check_dist.mjs` fait échouer le build sur un script en ligne ou externe.

```bash
pnpm --filter site dev       # http://localhost:4321
pnpm --filter site build     # site/dist
```

En production, le site est construit dans l'image Docker et servi par Caddy sur `SITE_DOMAIN` (voir [`docs/deploy.fr.md`](docs/deploy.fr.md)).

## Import

**Réglages › Notes**, section « Import », lit des fichiers `.md` et `.html`, un dossier entier ou une archive `.zip` (par exemple un « Exporter tout ») : les sous-dossiers deviennent des carnets imbriqués, l'en-tête YAML de nos exports est relu (étiquettes, statut, dates), le HTML est converti en Markdown. Tout se fait sur l'appareil, même hors ligne. Les images rangées avec les notes (même dossier ou même archive) et les images intégrées (`data:`) deviennent des pièces jointes ; une image introuvable ou refusée laisse un marqueur dans la note et peut être rattachée plus tard (« Rattacher des images »). Un réimport crée toujours de nouvelles notes. Mode d'emploi et limites : `docs/import.md`.

**Images inutilisées** : une image qu'aucune note, révision ou modèle ne cite pendant 30 jours est supprimée, puis son fichier 30 jours plus tard (job `PurgeUnusedAttachments`, chaque nuit à 4 h, ou `node ace attachments:purge-unused`).

## Venir de l'app Notes d'Apple

`scripts/export-apple-notes.js` exporte les notes de l'app Notes (macOS) en dossiers de fichiers HTML, à importer ensuite dans l'application. Mode d'emploi et limites : `docs/export-apple-notes.md`.

## Agents IA (serveur MCP)

Le serveur MCP (SPEC §10) répond sur `POST /mcp` (Streamable HTTP, sans état), authentifié par un jeton `Authorization: Bearer`.

1. Dans **Réglages › IA et agents**, créer un jeton (nom de l'agent, accès « Lecture et écriture » ou « Lecture seule »). Le jeton n'est affiché qu'une fois.
2. Copier la commande proposée, par exemple :

```bash
claude mcp add --transport http calepin-notes https://notes.example.com/mcp --header "Authorization: Bearer cpn_…"
```

   Pour Codex, choisir « Codex » : son CLI lit le jeton dans une variable d'environnement (`--bearer-token-env-var`), jamais dans la commande. Ajouter la ligne `export` au profil du shell (par exemple `~/.zshrc`) pour que Codex retrouve le jeton dans un nouveau terminal :

```bash
export CALEPIN_NOTES_MCP_TOKEN="cpn_…"
codex mcp add calepin-notes --url https://notes.example.com/mcp --bearer-token-env-var CALEPIN_NOTES_MCP_TOKEN
```

   Pour un autre agent, choisir « Autres agents » : le dialogue donne une configuration JSON à ajouter au fichier de configuration MCP de l'agent (le fichier et son format exact dépendent de l'agent) :

```json
{
  "mcpServers": {
    "calepin-notes": {
      "type": "http",
      "url": "https://notes.example.com/mcp",
      "headers": { "Authorization": "Bearer cpn_…" }
    }
  }
}
```

En local, l'adresse est `http://localhost:3333/mcp`. Un jeton se révoque depuis les mêmes réglages ; il cesse de fonctionner immédiatement.

- **Outils** : `search_notes`, `read_note`, `list_notebooks`, `list_tags`, `list_templates`, `list_attachments`, `read_attachment` (tous les jetons) ; `create_note` (avec `template` facultatif), `update_note` (refusé si `base_revision` est périmée, la version actuelle est renvoyée), `append_to_note`, `set_status`, `trash_note`, `create_notebook`, `rename_notebook`, `create_tag`, `add_attachment` (jetons « Lecture et écriture » seulement). Les pièces jointes sont des images (png, jpeg, webp, gif, 1 Mo au plus et 50 Mo par compte ; 10 Mo et 2 Go avec l'offre Pro) : `read_attachment` renvoie l'image en bloc image base64 (au-delà de 3,5 Mo, ses métadonnées seulement), `add_attachment(note_id, filename, data)` reçoit les octets en base64 (jusqu'à la taille maximale d'un fichier de l'offre) et ne modifie pas la note (ni révision ni `sync_seq`) ; ajouter deux fois la même image à une note renvoie la pièce existante (`created: false`). Aucun outil ne supprime définitivement : `trash_note` met à la corbeille.
- **Dates des modèles** : écrites dans le fuseau horaire du compte, relevé automatiquement depuis le navigateur.
- **Limites** : 120 requêtes par minute et par compte, 600 par adresse IP ; 30 créations de jeton par heure.
- **Activité** : chaque appel est journalisé 30 jours (`agent_activity`), visible dans la barre latérale ; une note lue ou écrite clignote, une note écrite porte la marque « Écrite par un agent » jusqu'à son ouverture. Purge chaque nuit par le worker (`server/start/scheduler.ts`), ou à la main avec `node ace agents:purge-activity`.
- **Temps réel** : les applications ouvertes reçoivent un signal SSE (`/__transmit`, AdonisJS Transmit) et tirent la synchronisation aussitôt ; sans ce signal, le tirage périodique de 30 s prend le relais. Avec plusieurs instances du serveur, `TRANSMIT_TRANSPORT=postgres` relaie ces signaux entre elles par PostgreSQL (`LISTEN`/`NOTIFY`), sans autre service.

### Planifier avec un agent

L'assistant de premier lancement (rouvrable depuis la page **Aide**) connecte un agent, puis propose une façon de travailler à deux : l'agent écrit un plan dans une note à partir du modèle « Plan d'implémentation », vous le relisez et l'annotez, puis l'agent travaille à partir de la note. Mode d'emploi, affiché aussi dans l'application (page Aide) : `docs/plan-with-your-agent.fr.md` (anglais : `docs/plan-with-your-agent.md`).

### Un carnet par projet, partagé par tous vos agents

Pour que les plans, décisions et recherches d'un projet ne restent pas dans des fichiers `ai-plan.md` d'un dépôt : un carnet par projet, une étiquette par type de note. **Réglages › IA et agents**, section « Contexte de projet pour vos agents », donne la règle à coller dans le `CLAUDE.md` ou l'`AGENTS.md` du dépôt, en français ou en anglais, avec l'identifiant du carnet ; la galerie de modèles a un thème « Agents IA » (contexte du projet, notes de recherche, passation de session). Mode d'emploi, affiché aussi sur la page Aide : `docs/agent-context.fr.md` (anglais : `docs/agent-context.md`).

## Double authentification

Un compte peut ajouter un code TOTP (application d'authentification) à son mot de passe, depuis les réglages. La connexion se fait alors en deux étapes : `POST /api/auth/login` répond 202 sans ouvrir de session, puis `POST /api/auth/two-factor` attend le code (ou un code de récupération à usage unique) dans les 10 minutes.

- **Stockage** : le secret est chiffré avec `APP_KEY` et lié au compte ; les codes de récupération sont hachés. Changer `APP_KEY` rend les secrets illisibles : les codes de récupération et la commande ci-dessous restent les seuls recours.
- **Limites** : à la connexion, 5 codes erronés depuis une adresse IP bloquent cette adresse sur le compte pendant 20 minutes, et 10 toutes adresses confondues bloquent la connexion du compte ; dans les réglages, 5 codes ou mots de passe erronés bloquent 20 minutes ; 10 envois de code par minute et par adresse IP. Un code TOTP accepté ne l'est jamais deux fois.
- **Utilisateur bloqué** (application et codes de récupération perdus) : après avoir vérifié son identité, `node ace two-factor:disable <email>` désactive la double authentification du compte, qui n'est plus protégé que par son mot de passe.
- Les jetons MCP ne sont pas concernés.

## Suppression du compte

Depuis **Réglages › Compte**, section « Supprimer le compte », avec le mot de passe (et un code si la double authentification est activée). Le compte est marqué supprimé (`users.deleted_at`) : toutes ses sessions et tous ses jetons MCP cessent de fonctionner, un e-mail de confirmation donne la date d'effacement, et l'adresse reste réservée.

- **Délai de grâce** : 30 jours. Une connexion avec le bon mot de passe (et le bon code) n'ouvre pas de session mais propose « Annuler la suppression ».
- **Purge** : `node ace accounts:purge-deleted` efface les comptes supprimés depuis plus de 30 jours, avec toutes leurs lignes (cascade) et leurs pièces jointes sur le disque. En production, le worker la lance chaque nuit (job `PurgeDeletedAccounts`, 3 h 45, heure de Paris) ; la commande reste disponible et peut être relancée sans risque.

## Serveur de production

Guide du serveur du service officiel (VPS avec Docker, HTTPS, e-mails et sauvegardes), réservé à son exploitant : installer l'application sur un autre serveur n'est pas autorisé (voir [Licence](#licence)) : [`docs/deploy.fr.md`](docs/deploy.fr.md) (English: [`docs/deploy.md`](docs/deploy.md)). Publier une version (image, déploiement, installateurs) en un tag : [`docs/release.fr.md`](docs/release.fr.md).

## Sauvegardes

En production, le worker sauvegarde chaque nuit, à 2 h 30 (heure de Paris) et avant les purges, la base (`pg_dump`) et les pièces jointes dans le volume `backups`, un dossier par sauvegarde. Il garde la dernière sauvegarde de chacun des 7 derniers jours et la dernière de chacun des 4 derniers dimanches. Les files de jobs (`queue_jobs`, `queue_schedules`) sont sauvegardées vides : après une restauration, les purges ne rattrapent pas les nuits écoulées depuis la sauvegarde.

- **Hors du serveur** : avec `BACKUP_RCLONE_REMOTE` et un remote rclone défini par des variables `RCLONE_CONFIG_<NOM>_*`, chaque sauvegarde est aussi copiée hors du serveur, par exemple dans un bucket S3 chiffré par un remote `crypt` (exemple dans `docker/.env.prod.example`). Les sauvegardes retirées par la rotation y sont supprimées par leur nom ; la copie distante n'est jamais un miroir.
- **À la main** : dans le worker, seul service qui monte le volume `backups` (lancée dans `app`, la sauvegarde serait perdue au prochain redémarrage) : `docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod exec worker node ace backup:run` (avant une mise à jour), et de même `backup:list`.
- **Restauration** : elle remplace toute la base et toutes les pièces jointes. Rien n'est effacé tant que les deux archives n'ont pas été lues en entier ; la base est ensuite remplacée en une seule transaction, schéma compris : après le retour à une sauvegarde antérieure à une mise à jour, les migrations de la version installée s'appliquent de nouveau au redémarrage. Ajouter `--from-remote` pour une sauvegarde qui n'existe plus que hors du serveur.
- **Données personnelles** : un compte purgé reste dans les sauvegardes jusqu'à leur rotation, soit au plus environ 5 semaines, y compris hors du serveur. La politique de confidentialité du service le mentionne.

```bash
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod stop app worker
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod run --rm worker node ace backup:restore <nom> --force
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod up -d
```

## Variables d'environnement

Voir `server/.env.example`. Notables : `APP_URL` (liens des e-mails), `REGISTRATION_OPEN` (fermer l'inscription publique), `MAIL_MAILER` (`smtp` : Mailpit en local, relais SMTP de Resend en production ; `resend` pour passer par l'API de Resend avec `RESEND_API_KEY`), `STRIPE_*` (paiement de l'offre Pro, rien n'est en vente sans elles : [`server/app/billing/README.md`](server/app/billing/README.md)). Production : `docker/.env.prod.example`.

## Limites connues

- iOS peut purger le stockage d'une PWA non utilisée pendant plusieurs semaines ; seules des modifications non encore synchronisées seraient alors perdues. L'état du stockage persistant est affiché dans **Réglages › Notes**, section « Stockage et hors ligne », d'où l'on peut aussi exporter toutes ses notes par précaution.

## Licence

Tous droits réservés : voir [`LICENSE`](LICENSE) (en anglais). Le code est public pour être lu, pas pour être réutilisé, et l'auto-hébergement n'est pas autorisé. Seuls les fichiers de [`examples/plugins/`](examples/plugins/) peuvent être copiés, pour écrire des plugins pour l'application.
