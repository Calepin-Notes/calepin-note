# 2026-12-31 21:00 : prototype de l'application iOS

Phase 18, tranche 1 (issue #97). L'app iPhone réutilise la SPA et le code Rust de `desktop/`. L'app de bureau et le site gardent leur comportement.

Vérifié ici : types Rust pour iOS, tests, build web du téléphone dans un navigateur au format iPhone. **Pas encore vérifié** : simulateur et iPhone, qui demandent un Mac.

- **Commandes** (Mac seulement) : `pnpm mobile:ios run` (app autonome, simulateur ou iPhone), `dev` (simulateur, rechargement à chaud, serveur local), `open` (Xcode, pour choisir l'équipe de signature). Script `desktop/scripts/ios.mjs`, arguments dans `ios_command.mjs`. Le projet Xcode est créé au premier lancement dans `desktop/src-tauri/gen/apple` (non versionné), avec l'icône du kit logo.
- **Mode Vite `mobile`** : `isNativeApp()` (`web/src/api/server_url.ts`) vaut pour le bureau et le téléphone : requêtes, temps réel, appels au fournisseur d'IA, clés dans le trousseau, liens externes. `isDesktop()` ne vaut plus que pour l'ordinateur : fenêtres, barre des menus, serveur local, plugins. Le téléphone n'a ni service worker, ni onglet « Avancé ».
- **Rust** : barre des menus, fenêtres de note, serveur local, fichiers personnels et plugins ne sont compilés que pour l'ordinateur. Session et clés dans le trousseau d'iOS (`keychain.rs`). Les cookies sont aussi enregistrés quand le téléphone suspend l'app, car il peut la fermer sans prévenir.
- **Droits** : une seule permission `mobile`, sans aucune commande de l'ordinateur ; CSP sans les fichiers personnels.
- **Marque** : `mobileIdentifier` et `iosMinimumSystemVersion` (17.0) dans `shared/src/brand.ts`.
- **Tests** : projet Playwright `phone-app` (`web/e2e/phone_app.spec.ts`, port 4175), tests de configuration dans `desktop/scripts`.
- **Guide** : `docs/ios-app.md` et `docs/ios-app.fr.md`, avec la liste à vérifier sur les iPhone.
