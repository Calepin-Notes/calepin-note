# Publier l'application de bureau macOS

Cette procédure produit le `.dmg` de l'application de bureau, le met en ligne et donne aux testeurs ce qu'il faut pour l'installer. English version: [`desktop-release.md`](desktop-release.md).

L'application n'est **ni signée ni notarisée** : il n'y a pas encore de compte Apple Developer (#115). La release est prête à le faire dès que les [secrets Apple](release.fr.md#signature-apple-macos) sont en place. D'ici là, elle s'installe quand même, mais macOS la bloque au premier lancement : la [partie 2](#2-installer-lapplication-à-envoyer-aux-testeurs) explique comment l'ouvrir.

## 1. Publier une version (mainteneur)

### Avant de commencer

- Le serveur de production répond en HTTPS (voir [`deploy.fr.md`](deploy.fr.md)). L'application est compilée **pour un seul serveur** : par défaut `https://<domaine du fichier de marque>`, sinon celui donné dans `VITE_SERVER_URL`.
- Pour un build local, sur un Mac : Node 24, pnpm, les Xcode Command Line Tools (`xcode-select --install`) et Rust (rustup). Détails dans [`desktop/README.md`](../desktop/README.md).

### Étape 1 : tester le build sur un Mac

```bash
pnpm install
pnpm desktop:build                                              # serveur par défaut
VITE_SERVER_URL=https://notes.example.com pnpm desktop:build    # un autre serveur
```

Le `.dmg` est écrit dans `desktop/src-tauri/target/release/bundle/dmg/`. Ouvrez-le, glissez l'application dans Applications, lancez-la et vérifiez au moins :

- la connexion à un compte ;
- la synchronisation d'une note avec la version web ;
- l'icône dans la barre des menus.

Un `.dmg` construit sur votre propre Mac s'ouvre sans blocage Gatekeeper : ce test ne montre pas ce que verront les testeurs.

### Étape 2 : publier

L'application de bureau sort avec le reste, par un tag de version : `pnpm release minor` (ou `patch`, `major`, un numéro). Le workflow **Release** construit le `.dmg` avec ce numéro, pour le serveur de la variable `APP_URL`. Il met à jour le serveur, puis publie la release `vX.Y.Z` avec le `.dmg`. Mise en place et détails : [`release.fr.md`](release.fr.md).

Le numéro de `desktop/package.json` ne sert plus qu'aux builds locaux : celui d'une release vient de son tag.

### Étape 3 : partager le lien

- Dépôt public : donnez le lien de la release, ou `https://github.com/<compte>/<dépôt>/releases/latest`, qui suit la dernière version publiée.
- Dépôt privé : seuls les membres du dépôt peuvent télécharger. Téléchargez le `.dmg` et mettez-le ailleurs (votre site, un stockage partagé).

Envoyez aux testeurs le lien et la partie 2 ci-dessous.

### Limites actuelles

- **Un `.dmg` par processeur** : `_aarch64.dmg` pour les puces Apple (M1 et suivants), `_x64.dmg` pour les Mac Intel. Un build local vise le processeur du Mac ; pour l'autre, `rustup target add x86_64-apple-darwin` puis `pnpm desktop:build --target x86_64-apple-darwin` (fichier dans `target/x86_64-apple-darwin/release/bundle/dmg/`).
- **Mises à jour automatiques** : seulement pour les versions publiées avec la [clé de signature](release.fr.md#clé-de-signature-des-mises-à-jour). Une version installée avant, et un build local, se mettent à jour à la main. Le `.deb` aussi : son application affiche un avis avec le lien de téléchargement quand une version plus récente existe.
- **Trousseau** : chaque build a une signature différente, donc macOS peut redemander le mot de passe du trousseau après une mise à jour.

## 2. Installer l'application (à envoyer aux testeurs)

> Il faut un Mac sous macOS 12 ou plus récent et un compte sur le serveur.

### Installer

1. Téléchargez le fichier `.dmg` de votre Mac et ouvrez-le : `_aarch64` pour une puce Apple (M1 ou plus récent), `_x64` pour un processeur Intel (menu Pomme › À propos de ce Mac).
2. Glissez l'application dans le dossier **Applications**.
3. Éjectez le disque (icône dans le Finder) et supprimez le `.dmg` si vous voulez.

### Premier lancement

L'application n'est pas encore signée par Apple : macOS la bloque la première fois. C'est normal, et il suffit de le faire une seule fois.

1. Ouvrez l'application depuis Applications. macOS affiche un avertissement : cliquez sur **Terminé** (ou **OK**).
2. Ouvrez **Réglages Système › Confidentialité et sécurité**.
3. En bas de la page, à côté du message sur l'application bloquée, cliquez sur **Ouvrir quand même**, puis confirmez avec votre mot de passe ou Touch ID.
4. L'application s'ouvre. Les lancements suivants se font normalement.

**Si macOS dit que l'application « est endommagée »**, ouvrez le Terminal et lancez la commande suivante, en remplaçant `Calepin Notes` par le nom de l'application tel qu'il apparaît dans le dossier Applications :

```bash
xattr -dr com.apple.quarantine "/Applications/Calepin Notes.app"
```

Relancez ensuite l'application.

### Mot de passe du trousseau

L'application range votre session dans le trousseau de macOS. Après une mise à jour, macOS peut demander l'autorisation d'y accéder, car chaque version a une signature différente : saisissez le mot de passe de votre session Mac et cliquez sur **Toujours autoriser**.

### Mettre à jour

L'application se met à jour seule : elle télécharge la nouvelle version pendant que vous travaillez et l'installe quand vous la quittez. Vous la retrouvez à jour au lancement suivant, sans refaire « Ouvrir quand même ». Il faut que l'application soit dans Applications, pas ouverte depuis le disque du `.dmg`.

Pour le faire à la main : téléchargez le nouveau `.dmg`, quittez l'application (icône dans la barre des menus › Quitter, ou Cmd+Q), puis glissez la nouvelle version dans Applications et choisissez **Remplacer**. Vos notes ne sont pas perdues : elles sont sur le serveur et dans les données de l'application. Il faudra peut-être refaire « Ouvrir quand même » et autoriser le trousseau.

### Fermer ou quitter

Fermer la fenêtre ne quitte pas l'application : elle reste dans la barre des menus, prête à servir. Pour la quitter, utilisez l'icône de la barre des menus › Quitter, ou Cmd+Q.

## 3. Windows et Linux (bêta, à envoyer aux testeurs)

Les fichiers sont sur la page de la release, à côté du `.dmg`. Ces versions n'ont pas encore été éprouvées comme celle de macOS.

### Windows

Il faut Windows 10 ou 11, 64 bits. Ouvrez le fichier `-setup.exe` : l'application s'installe pour votre compte, sans droits d'administrateur. L'installateur n'est pas signé : si SmartScreen affiche « Windows a protégé votre ordinateur », cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**. S'il manque WebView2 (fourni avec Windows 11), l'installateur le télécharge. L'application se met ensuite à jour seule, quand vous la quittez ; vous pouvez aussi lancer le nouvel installateur.

### Linux

Il faut un système 64 bits (x86-64), Ubuntu 22.04, Debian 12 ou plus récent.

- **`.deb`** : `sudo apt install ./<fichier>.deb`. Pour mettre à jour, refaites-le avec le nouveau fichier, puis quittez l'application et rouvrez-la ; elle prévient quand une version plus récente existe.
- **`.AppImage`** : `chmod +x <fichier>.AppImage`, puis ouvrez-le. Rien n'est installé ; le fichier est remplacé par la nouvelle version quand vous quittez l'application. S'il ne s'ouvre pas et parle de FUSE, installez `libfuse2` (`libfuse2t64` depuis Ubuntu 24.04).
