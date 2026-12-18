# Publier l'application de bureau macOS

Cette procédure produit le `.dmg` de l'application de bureau, le met en ligne et donne aux testeurs ce qu'il faut pour l'installer. English version: [`desktop-release.en.md`](desktop-release.en.md).

L'application n'est **ni signée ni notarisée** : il n'y a pas encore de compte Apple Developer (#115). Elle s'installe quand même, mais macOS la bloque au premier lancement : la [partie 2](#2-installer-lapplication-à-envoyer-aux-testeurs) explique comment l'ouvrir.

## 1. Publier une version (mainteneur)

### Avant de commencer

- Le serveur de production répond en HTTPS (voir [`deploy.md`](deploy.md)). L'application est compilée **pour un seul serveur** : par défaut `https://<domaine du fichier de marque>`, sinon celui donné dans `VITE_SERVER_URL`.
- Pour un build local, sur un Mac : Node 24, pnpm, les Xcode Command Line Tools (`xcode-select --install`) et Rust (rustup). Détails dans [`desktop/README.md`](../desktop/README.md).

### Étape 1 : choisir le numéro de version

Augmentez `version` dans `desktop/package.json` (par exemple `0.1.0` → `0.2.0`) et faites-le passer par une PR, comme tout changement. **Attendez que cette PR soit fusionnée** avant l'étape 3 : le workflow lit le numéro sur `main`, et lancé trop tôt il remplacerait le `.dmg` de la version précédente. Ce numéro devient la version affichée par macOS, le nom du `.dmg` et le tag de la release (`desktop-v0.2.0`). Si vous relancez la publication avec le même numéro, le fichier de la release existante est remplacé.

### Étape 2 : tester le build sur un Mac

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

### Étape 3 : construire et publier avec GitHub Actions

1. Sur GitHub : **Actions › Desktop release › Run workflow**, sur la branche `main`.
2. `server_url` : laissez vide pour le domaine de production, sinon l'URL du serveur.
3. Cochez `draft_release`.
4. Lancez. Le build peut prendre jusqu'à 30 minutes (délai maximal du workflow). Les minutes macOS sont facturées plus cher que les autres : ne lancez le workflow qu'après l'étape 2.
5. Dans **Releases**, ouvrez le brouillon `Desktop <version>`. Remplacez les notes par ce qui a changé et par le lien vers la procédure d'installation (partie 2), puis **Publish release**.

Sans `draft_release`, le `.dmg` reste seulement disponible 14 jours comme artefact du workflow, ce qui est utile pour un essai.

### Étape 4 : partager le lien

- Dépôt public : donnez le lien de la release, ou `https://github.com/<compte>/<dépôt>/releases/latest` tant que le dépôt ne publie que des releases `desktop-v*` (ce lien suit la dernière release publiée, quelle qu'elle soit).
- Dépôt privé : seuls les membres du dépôt peuvent télécharger. Téléchargez le `.dmg` et mettez-le ailleurs (votre site, un stockage partagé).

Envoyez aux testeurs le lien et la partie 2 ci-dessous.

### Limites actuelles

- **Apple Silicon uniquement** (M1 et suivants). Les Mac Intel ne sont pas pris en charge (#117).
- **Pas de mise à jour automatique** (#116) : pour mettre à jour, on télécharge le nouveau `.dmg` et on remplace l'application. Les notes sont conservées.
- **Trousseau** : chaque build a une signature différente, donc macOS peut redemander le mot de passe du trousseau après une mise à jour.

## 2. Installer l'application (à envoyer aux testeurs)

> Il faut un Mac avec une puce Apple (M1 ou plus récent) et un compte sur le serveur.

### Installer

1. Téléchargez le fichier `.dmg` et ouvrez-le.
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

Téléchargez le nouveau `.dmg`, quittez l'application (icône dans la barre des menus › Quitter, ou Cmd+Q), puis glissez la nouvelle version dans Applications et choisissez **Remplacer**. Vos notes ne sont pas perdues : elles sont sur le serveur et dans les données de l'application. Il faudra peut-être refaire « Ouvrir quand même » et autoriser le trousseau.

### Fermer ou quitter

Fermer la fenêtre ne quitte pas l'application : elle reste dans la barre des menus, prête à servir. Pour la quitter, utilisez l'icône de la barre des menus › Quitter, ou Cmd+Q.
