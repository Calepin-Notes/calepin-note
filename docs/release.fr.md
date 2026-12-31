# Publier une version

Un seul tag `vX.Y.Z` publie tout. English version: [`release.md`](release.md).

```bash
pnpm release minor        # ou patch, major, ou un numéro : pnpm release 1.4.0
```

Le script pose le tag sur le dernier commit de `origin/main` et le pousse. Le workflow GitHub **Release** (`.github/workflows/release.yml`) prend alors le relais :

| Étape | Ce qu'elle fait |
| --- | --- |
| `verify` | Refuse un tag qui n'est pas de la forme `vX.Y.Z` ou qui ne pointe pas sur un commit de `main`. S'arrête, avant tout déploiement, si le [dépôt des installateurs](#dépôt-des-installateurs) n'est pas prêt. |
| `image` | Construit l'image de production et la pousse sur `ghcr.io/calepin-notes/calepin-note`, avec les tags `X.Y.Z`, `X.Y` et `latest`. |
| `deploy` | Se connecte au serveur en SSH. Il y fait un `git checkout` du tag et lance `scripts/deploy.sh` : sauvegarde, `docker compose pull`, redémarrage, attente que les conteneurs soient sains, puis recréation de Caddy pour qu'il lise le `Caddyfile` de la version (quelques secondes de coupure ; si le serveur a son propre proxy, reportez-y vous-même les changements du `Caddyfile`). Il vérifie ensuite `https://<domaine>/health`, puis, si `SITE_DOMAIN` est réglé sur le serveur, que le site répond à un navigateur anglais et à un navigateur français (`scripts/check-site.sh`). |
| `desktop` | Construit les installateurs avec le numéro `X.Y.Z`, un runner par système : deux `.dmg` macOS (puce Apple et Intel), `-setup.exe` Windows, `.AppImage` et `.deb` Linux, pour le serveur `APP_URL`. Tourne en même temps que `image` et `deploy`. |
| `release` | Publie la release `vX.Y.Z` avec les installateurs dans le dépôt public `brand.downloadsRepository`, puis la même ici, avec des notes écrites par `scripts/release_notes.mjs` : commits classés par type et entrées du changelog ajoutées depuis la dernière release publiée. Elle n'arrive qu'une fois le serveur passé à la même version. Chaque installateur y est aussi publié sous un nom fixe (`brand.desktopDownloads`, par exemple `Calepin-Notes-macOS.dmg`) : les boutons du site de présentation pointent vers `releases/latest/download/<ce nom>`, donc toujours vers la dernière version. Si les paquets sont signés, `scripts/desktop_updates.mjs` ajoute `latest.json`, que lisent les applications installées pour se mettre à jour. |

Le site de présentation (`site/`) est dans la même image : le déploiement le met à jour avec l'application.

Les tests ne sont pas relancés : les PR fusionnées dans `main` les ont déjà passés. Le numéro de version n'est écrit que dans le tag. Aucun commit n'est créé, donc `main` ne change toujours que par des PR.

## 1. Mise en place (une seule fois)

### Sur le serveur

1. Le serveur est installé selon [`deploy.fr.md`](deploy.fr.md), à partir d'un clone du dépôt. Chaque déploiement fait un `git checkout` du tag dans ce clone. Il ne doit donc contenir **aucune modification locale**, mentions légales comprises : elles passent par une PR, comme le reste. L'image est construite par GitHub à partir de `main`.
2. Créez un utilisateur de déploiement, ou reprenez celui qui a installé le serveur. Il doit être propriétaire du clone et membre du groupe `docker`.
3. Sur votre Mac, créez une clé SSH réservée au déploiement, sans phrase de passe, et autorisez-la sur le serveur :

   ```bash
   ssh-keygen -t ed25519 -f calepin-deploy -N '' -C calepin-deploy
   ssh-copy-id -i calepin-deploy.pub <utilisateur>@<serveur>
   ssh-keyscan -p 22 <serveur>          # empreinte du serveur, pour DEPLOY_KNOWN_HOSTS
   ```

4. Lisibilité de l'image : poussée par le workflow d'un dépôt public, elle hérite de sa visibilité (publique). Après la première release, vérifiez dans **Packages** du compte GitHub qu'elle est bien publique. Si elle est privée, connectez une fois le serveur au registre avec un jeton (classic) qui a seulement le droit `read:packages` :

   ```bash
   echo <jeton> | docker login ghcr.io -u <compte GitHub> --password-stdin
   ```

### Sur GitHub

Dans **Settings › Secrets and variables › Actions** :

| Nom | Type | Valeur |
| --- | --- | --- |
| `DEPLOY_SSH_KEY` | secret | Contenu de la clé privée `calepin-deploy`. |
| `DEPLOY_KNOWN_HOSTS` | secret | Sortie de `ssh-keyscan` : la connexion refuse tout serveur dont l'empreinte diffère. |
| `DEPLOY_HOST` | variable | Nom ou adresse du serveur. |
| `DEPLOY_USER` | variable | Utilisateur de déploiement. |
| `DEPLOY_PATH` | variable | Chemin du clone sur le serveur, par exemple `/home/calepin/calepin`. |
| `DEPLOY_PORT` | variable | Port SSH, si ce n'est pas 22. |
| `APP_URL` | variable | Adresse publique de l'application, par exemple `https://app.calepinnotes.com`. Elle sert au contrôle `/health` et désigne le serveur pour lequel le `.dmg` est construit (vide : le domaine du fichier de marque). |
| `IMAGE_PLATFORMS` | variable | Seulement pour un serveur ARM : `linux/arm64`. La valeur par défaut est `linux/amd64`. |

Mettez les variables au niveau du **dépôt** : le job `desktop` lit `APP_URL` sans passer par l'environnement. Mettez les deux secrets `DEPLOY_*` dans l'environnement `production` (**Settings › Environments**), pas au niveau du dépôt : il ne les donne qu'au job `deploy`. Configurez-le aussi ainsi, ce qui est recommandé, car toute personne qui peut pousser sur le dépôt peut sinon déployer en poussant un tag :

- **Required reviewers** : chaque déploiement attend votre approbation dans l'onglet du run. L'image et le `.dmg` se construisent en attendant.
- **Deployment branches and tags** › *Selected branches and tags*, avec la règle de tag `v*.*.*` : aucun autre workflow, ni aucune branche, ne peut lire la clé SSH.

Le premier déploiement fait passer le serveur de l'image construite sur place à celle du registre. `scripts/deploy.sh` ajoute `CALEPIN_IMAGE` et `CALEPIN_IMAGE_TAG` à `docker/.env.prod`, si bien qu'un `dc up -d` lancé plus tard à la main garde la même image.

### Dépôt des installateurs

Les installateurs et le flux des mises à jour sont publiés dans un dépôt public sans aucun code, `Calepin-Notes/calepin-releases` (`brand.downloadsRepository`), pour que celui-ci puisse être privé. Sans lui, la release s'arrête à `verify`.

1. Créez le dépôt, **public**, et mettez-y les deux fichiers de [`docs/downloads-repository/`](downloads-repository/README.fr.md) : ce sont sa page d'accueil et le guide d'installation vers lequel renvoient les notes de release.
2. Copiez-y la release actuelle, pour que les boutons du site fonctionnent dès le déploiement de la version suivante :

   ```bash
   gh release download v0.6.0 --repo Calepin-Notes/calepin-note --dir seed
   gh release create v0.6.0 seed/* --repo Calepin-Notes/calepin-releases --title v0.6.0 --notes "Installers of Calepin Notes 0.6.0."
   ```

3. Créez un jeton **fine-grained** (GitHub › Settings › Developer settings) : propriétaire `Calepin-Notes`, ce seul dépôt, permission **Contents: Read and write**. Ajoutez-le ici, au niveau du **dépôt**, comme secret `DOWNLOADS_REPO_TOKEN`. Il expire : notez la date, car une release s'arrête ensuite à `verify`.

Les applications jusqu'à la 0.6.0 cherchent leurs mises à jour dans le dépôt du code. Avant de le rendre privé, publiez au moins une release de cette façon et laissez à ces applications le temps de se mettre à jour : celle qui la manque devra être réinstallée à la main. Le clone du serveur et l'image ont alors aussi besoin d'un accès : une [clé de déploiement](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys) en lecture seule pour `git fetch`, et la connexion au registre décrite plus haut.

### Clé de signature des mises à jour

L'application de bureau n'installe que des mises à jour signées par vous. Créez la clé une seule fois, sur votre ordinateur, depuis le dépôt :

```bash
pnpm --filter desktop exec tauri signer generate -w ~/.tauri/calepin-notes.key
```

La commande demande un mot de passe et écrit deux fichiers. Ajoutez au niveau du **dépôt** (le job `desktop` n'a pas accès à l'environnement `production`) :

| Nom | Type | Valeur |
| --- | --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | secret | Contenu de `~/.tauri/calepin-notes.key`. |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | secret | Le mot de passe choisi. |
| `DESKTOP_UPDATE_PUBLIC_KEY` | variable | Contenu de `~/.tauri/calepin-notes.key.pub`. |

**Gardez une copie de la clé et du mot de passe hors de GitHub** (gestionnaire de mots de passe). Si vous perdez l'un des deux, les applications déjà installées ne pourront plus se mettre à jour : il faudra les réinstaller à la main.

Sans ces réglages, la release se publie normalement, mais les applications ne se mettent pas à jour. S'il manque une des deux clés, le build s'arrête. La première version publiée avec la clé s'installe à la main ; les suivantes arrivent seules.

### Signature Apple (macOS)

Sans elle, macOS bloque le premier lancement de l'application téléchargée (« Apple could not verify… »). Il faut un compte payant au [programme Apple Developer](https://developer.apple.com/programs/) ; un compte gratuit ne permet pas la notarisation. Avec une inscription individuelle, la signature porte votre nom légal, que tout le monde peut lire dans l'application.

1. **Certificat**, sur votre Mac, avec le compte titulaire (*Account Holder*) :
   - Trousseaux d'accès › Assistant de certification › **Demander un certificat à une autorité de certificat**, enregistré sur le disque ;
   - [Certificates, IDs & Profiles](https://developer.apple.com/account/resources/certificates/list) › **+** › **Developer ID Application**, avec ce fichier ; téléchargez le `.cer` et ouvrez-le ;
   - Trousseaux d'accès › session › **Mes certificats** : clic droit sur « Developer ID Application: … » › Exporter, au format `.p12`, avec un mot de passe ;
   - copiez-le en base64 : `openssl base64 -A -in certificat.p12 | pbcopy`.
2. **Clé de notarisation** : [App Store Connect](https://appstoreconnect.apple.com/access/integrations/api) › Utilisateurs et accès › Intégrations › clés d'**équipe**, rôle **Developer**. Notez l'*Issuer ID* et le *Key ID*, puis téléchargez le `.p8` (une seule fois possible).
3. Ajoutez ces cinq secrets au niveau du **dépôt** :

| Nom | Type | Valeur |
| --- | --- | --- |
| `APPLE_CERTIFICATE` | secret | Le `.p12` en base64. |
| `APPLE_CERTIFICATE_PASSWORD` | secret | Le mot de passe choisi à l'export. |
| `APPLE_API_ISSUER` | secret | L'*Issuer ID*. |
| `APPLE_API_KEY` | secret | Le *Key ID*. |
| `APPLE_API_PRIVATE_KEY` | secret | Le contenu du fichier `.p8`, lignes `BEGIN` et `END` comprises. |

Gardez une copie du `.p12`, de son mot de passe et du `.p8` hors de GitHub (gestionnaire de mots de passe).

Les deux `.dmg` sont alors signés et l'application notarisée ; le job `desktop` vérifie ensuite que macOS l'accepte, sinon la release s'arrête. Sans aucun de ces secrets, la signature reste ad hoc et la release se publie comme avant. S'il en manque une partie, le build s'arrête et nomme ce qui manque (`APPLE_API_KEY_PATH` correspond au secret `APPLE_API_PRIVATE_KEY`). La notarisation dure en général quelques minutes, parfois bien plus pour un nouveau compte : si le job dépasse son délai, relancez-le.

## 2. Publier

1. Fusionnez dans `main` tout ce qui doit partir, avec son changelog et ses nouveautés : une entrée dans `web/src/whats_new/releases.ts`, numérotée comme la version à venir, avec sa date et 2 à 5 phrases courtes en français et en anglais, écrites pour les utilisateurs. L'application l'annonce une fois après la mise à jour. Une entrée dont le numéro dépasse celui de la version publiée reste cachée.
2. Lancez, depuis n'importe quelle branche :

   ```bash
   pnpm release patch        # 1.2.3 → 1.2.4 : corrections (ou fix)
   pnpm release minor        # 1.2.3 → 1.3.0 : nouveautés (ou feat)
   pnpm release major        # 1.2.3 → 2.0.0
   pnpm release 1.3.0        # un numéro précis
   pnpm release patch --commit <sha>   # un autre commit de main que le dernier
   pnpm release patch --dry-run        # affiche la version et les notes, ne crée rien
   ```

   Le script récupère `origin`, calcule le numéro et refuse :

   - un numéro qui n'est pas plus grand que le dernier tag `vX.Y.Z` ;
   - un tag qui existe déjà ;
   - une version sans aucun commit depuis la précédente ;
   - des mentions légales qui contiennent encore des `[à compléter]`. `--skip-legal-check` lève ce contrôle pour un serveur qui n'est pas encore ouvert au public ;
   - une version sans nouveautés : aucune entrée plus récente que le dernier tag. `--skip-whats-new` lève ce contrôle pour une version de corrections, qui n'annonce rien.

   Il affiche ensuite le commit visé, un aperçu des notes, et demande confirmation (`--yes` pour ne pas la demander). Les commits locaux qui ne sont pas sur `origin/main` ne partent pas, et le script le signale.
   `scripts/release.mjs` et `scripts/release_notes.mjs` sont communs à plusieurs dépôts. Ce qui est propre à celui-ci (contrôles des mentions légales et des nouveautés, langue des notes) est dans `scripts/release_config.mjs`.
3. Suivez le run dans **Actions › Release**. Comptez 15 à 30 minutes, surtout à cause du build macOS.
4. Partagez le lien de la release, ou `https://github.com/Calepin-Notes/calepin-releases/releases/latest`, avec la [procédure d'installation](desktop-release.fr.md#2-installer-lapplication-à-envoyer-aux-testeurs) pour les testeurs.

Vous pouvez tester le `.dmg` sur un Mac avant de publier : `pnpm desktop:build` (voir [`desktop-release.fr.md`](desktop-release.fr.md)).

## 3. Quand une étape échoue

- **`verify`**, à propos du dépôt des installateurs : corrigez [son installation](#dépôt-des-installateurs), puis relancez le job.
- **`verify`**, sinon : le tag ne pointe pas sur `main`. Supprimez-le (`git push origin :refs/tags/vX.Y.Z && git tag -d vX.Y.Z`), puis recommencez.
- **`image` ou `desktop`** (panne passagère) : **Re-run failed jobs** sur le même run. Rien n'a été déployé ni publié.
- **`deploy`** : `scripts/deploy.sh` s'arrête si les conteneurs ne deviennent pas sains en 5 minutes et affiche la commande pour revenir à la version précédente. La release n'est pas publiée. Regardez sur le serveur `dc ps` et `dc logs app migrate caddy`. Si c'est le contrôle du site qui échoue, la nouvelle version tourne déjà : relancez `sh scripts/check-site.sh https://<SITE_DOMAIN>` et regardez `dc logs caddy site`.
- **`release`** : relancer le job remplace les installateurs de la release au lieu de la recréer.

Pour corriger un problème, faites une PR puis une nouvelle version (`pnpm release patch`). On ne déplace pas un tag déjà poussé.

## 4. Revenir à une version précédente

Sur le serveur, depuis le clone :

```bash
git checkout --detach v1.2.3
sh scripts/deploy.sh ghcr.io/calepin-notes/calepin-note 1.2.3
```

Les migrations déjà appliquées **ne sont pas annulées**. Si la version fautive a modifié la base d'une façon que l'ancienne ne comprend pas, restaurez la sauvegarde prise juste avant le déploiement ([`deploy.fr.md` § 7](deploy.fr.md#7-sauvegardes)).
