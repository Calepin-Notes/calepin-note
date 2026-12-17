# 2026-12-18

## Plugins locaux, manifeste et accord de l'utilisateur (phase 15, issue #210)

Deuxième tranche de la phase 15 (parapluie #114), construite sur #209.

- Application de bureau uniquement : un plugin est un dossier `plugins/<id>/` du dossier de configuration de l'application, avec un `manifest.json` (`id`, `name`, `version` obligatoires ; `description`, `author`, `main` (par défaut `main.js`), `styles`, `minAppVersion` facultatifs). L'`id` (minuscules, chiffres, tirets) est le nom du dossier.
- Aucun plugin ne s'exécute sans action de l'utilisateur (SPEC §8.10). Nouvelle section **Réglages › Plugins** : une ligne par dossier (nom, version, auteur, description, état : désactivé, actif, en échec avec le message, modifié, incompatible, invalide avec la raison), un interrupteur, une confirmation avant l'activation, « Ouvrir le dossier des plugins », « Actualiser », « Recharger l'application » quand un accord change.
- Activer un plugin approuve l'**empreinte SHA-256** de ses fichiers (chemins et contenus, fichiers cachés exclus), gardée côté natif dans `plugins.json`. Un plugin dont les fichiers ont changé reste désactivé jusqu'à un nouvel accord ; un accord sur des fichiers modifiés entre-temps est refusé.
- Au démarrage, chaque fenêtre exécute les plugins approuvés et inchangés, l'un après l'autre par id : styles liés, module principal importé, export par défaut appelé avec l'API du plugin (`activate(api)`, `api.plugin` pour l'instant ; #211 ajoute les points d'extension). Une erreur n'arrête ni les autres plugins, ni `init.js` (exécuté ensuite), ni l'application.
- Le schéma `userfiles` sert `plugins/<id>/<chemin>` seulement pour les plugins approuvés et inchangés au dernier listage : pas de fichier caché, pas de chemin hors du dossier, pas de lien symbolique.
- Commandes natives `plugins_list` (toutes les fenêtres), `plugins_approve`, `plugins_revoke`, `plugins_open_dir` (fenêtre principale). Dépendances Rust `sha2` et `percent-encoding`.
- Créés : `desktop/src-tauri/src/plugins.rs`, `web/src/plugins/api.ts`, `web/src/helpers/desktop_plugins.ts`, `web/src/helpers/plugin_loader.ts`, `web/src/helpers/plugin_settings.ts`, `web/src/stores/plugins.ts`, `web/src/components/settings/plugins/PluginsSection.vue`, `PluginRow.vue`, `web/src/test/plugins.ts` et leurs tests.
- Modifiés : `desktop/src-tauri/src/user_files.rs`, `lib.rs`, `build.rs`, `Cargo.toml`, `desktop/scripts/tauri_config.mjs` (+ tests), `web/src/helpers/user_files_loader.ts` (`linkStyleSheet`), `web/src/main.ts`, `web/src/pages/app/SettingsPage.vue`, `web/src/locales/{fr,en}/settings.json`, `desktop/README.md`.
- Pas de test Playwright : tout cela n'existe que dans l'application de bureau, que Playwright ne pilote pas (comme #209).
