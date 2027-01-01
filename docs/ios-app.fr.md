# L'app iPhone, sur ton propre iPhone

Comment construire le prototype iOS (phase 18, tranches 1 et 2, issue #97) sur un Mac et l'installer sur un iPhone avec un compte Apple gratuit. English version: [`ios-app.md`](ios-app.md). La suite : [`mobile-app-plan.md`](mobile-app-plan.md) (en anglais).

Rien de ceci n'a encore tourné sur un simulateur ou un iPhone. La signature avec un compte gratuit, en particulier, est une vérification de cette tranche, pas un résultat acquis.

## 1. Préparer le Mac (une fois)

1. Xcode, depuis l'App Store. L'ouvrir une fois et le laisser installer la plateforme iOS.
2. [Homebrew](https://brew.sh), Node 24, pnpm et [Rust](https://rustup.rs).
3. Les cibles iOS de Rust, et CocoaPods :

   ```bash
   rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim
   brew install cocoapods
   ```

4. Dans le dépôt : `pnpm install`.

Le premier lancement peut installer d'autres outils avec Homebrew (`xcodegen`, `libimobiledevice`).

## 2. Dans le simulateur

Aucun compte Apple nécessaire.

```bash
pnpm mobile:ios run "iPhone 16e"
```

Sans nom, la commande demande l'appareil. La première compilation prend plusieurs minutes. L'app parle au serveur de production : **utilise un compte de test**, pas tes vraies notes.

Pour travailler sur le code avec ton serveur local, lance `pnpm dev`, puis dans un autre terminal :

```bash
pnpm mobile:ios dev "iPhone 16e"
```

## 3. Sur ton iPhone

1. Xcode › Settings › Accounts : ajoute ton compte Apple. Une « Personal Team » apparaît.
2. Branche l'iPhone et accepte « Se fier à cet ordinateur ».
3. Lance `pnpm mobile:ios open`. Xcode ouvre le projet ; **laisse le terminal ouvert**, Xcode en a besoin.
4. Dans Xcode, sélectionne le projet, sa cible `_iOS`, puis **Signing & Capabilities** : coche « Automatically manage signing » et choisis ta Personal Team.
5. Choisis ton iPhone en haut de la fenêtre et appuie sur ▶.
6. Sur l'iPhone, active Réglages › Confidentialité et sécurité › **Mode développeur** quand il le demande, et redémarre-le.
7. Si l'iPhone refuse d'ouvrir l'app : Réglages › Général › VPN et gestion de l'appareil, fais confiance à ton compte de développeur.

Fais de même avec le second iPhone. Une fois installée, l'app fonctionne sans le Mac.

Les fois suivantes, iPhone branché : `pnpm mobile:ios run`, puis choisis-le dans la liste. Si plusieurs équipes sont trouvées, donne l'identifiant de la tienne : `APPLE_DEVELOPMENT_TEAM=XXXXXXXXXX pnpm mobile:ios run`.

**Après 7 jours, l'app ne s'ouvre plus.** Réinstalle-la de la même façon, par-dessus l'ancienne. **Ne la supprime pas avant** : ses modifications pas encore envoyées seraient perdues.

## Liste de vérification

Dis ce qui échoue, avec le modèle d'iPhone et la version d'iOS.

| # | Faire | Attendu |
| --- | --- | --- |
| 1 | Installer avec la Personal Team | L'app s'ouvre |
| 2 | Se connecter avec un compte de test | Les notes arrivent |
| 3 | Balayer l'app pour la fermer, la rouvrir | Toujours connecté |
| 4 | Mode avion, écrire une note, fermer l'app en la balayant, la rouvrir | La note est là |
| 5 | Quitter le mode avion | La note arrive dans l'app web |
| 6 | Redémarrer l'iPhone, ouvrir l'app | Connecté, notes présentes |
| 7 | Écrire une note en mode avion, puis réinstaller l'app par-dessus elle-même | La note pas encore envoyée est toujours là |
| 8 | Modifier la même note sur les deux iPhone en mode avion, puis les reconnecter | Une fusion ou une copie de conflit, rien de perdu |
| 9 | Écrire dans une note | La barre d'édition est posée sur le clavier, le texte n'est pas caché |
| 10 | Regarder le haut et le bas de chaque écran | Rien sous la Dynamic Island, l'encoche ou la barre d'accueil |
| 11 | Ouvrir une très longue note, défiler, écrire | Fluide |
| 12 | Toucher un lien web dans une note | Il s'ouvre dans Safari |
| 13 | Ajouter une photo à une note, depuis la photothèque puis avec l'appareil photo | Elle apparaît, et sur le web aussi |
| 14 | Exporter une note | **Il ne se passe sans doute rien** : à confirmer |
| 15 | Dans Xcode, Signing & Capabilities › + Capability › App Groups | Savoir si la Personal Team a le droit de l'ajouter. La retirer ensuite |
| 16 | Écrire une note avec une photo en mode avion. iPhone branché, Safari sur le Mac › Développement › l'iPhone › l'app, Console : lancer la ligne ci-dessous, puis balayer l'app. Quitter le mode avion, la rouvrir et se reconnecter si elle le demande | La note pas encore envoyée est revenue avec sa photo, puis arrive dans l'app web |

La ligne 16 joue ce que fait le système quand il efface le stockage de la vue web :

```js
for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name)
```

La ligne 15 décide si le partage depuis d'autres apps et le widget sont possibles sans le programme payant.

## Si ça ne marche pas

- **Une autre icône, ou un projet bizarre** : supprime `desktop/src-tauri/gen/apple` et recommence. Le dossier est généré ; il faudra choisir l'équipe de signature à nouveau.
- **« The bundle identifier is not available »** : dis-le, c'est `mobileIdentifier` dans `shared/src/brand.ts`.
- **Le simulateur est introuvable** : `xcrun simctl list devices available` donne les noms.
- **Un autre serveur** : `VITE_SERVER_URL=https://notes.example.com pnpm mobile:ios run`. Une adresse en `http` simple ne marche que pour `localhost`, donc dans le simulateur.
- **Pour lire les erreurs de l'app** : Safari sur le Mac, menu Développement, puis l'iPhone (sur l'iPhone, Réglages › Apps › Safari › Avancé › Inspecteur web).
