# 2026-12-17

## `styles.css` et `init.js` de l'utilisateur (phase 15, issue #209)

Première tranche de la phase 15 (parapluie #114).

- Application de bureau uniquement : les fichiers `styles.css` et `init.js` du dossier de configuration de l'application (`~/Library/Application Support/<identifiant>/` sur macOS, `%APPDATA%\<identifiant>\` sur Windows, `~/.config/<identifiant>/` sur Linux) sont chargés au démarrage, dans toutes les fenêtres (SPEC §8.10).
- Désactivé par défaut. Nouvelle section **Réglages › Fichiers personnalisés** : interrupteur (propre à l'appareil, clé `desktop.userFiles` du `localStorage`) avec un avertissement (`init.js` a tous les droits de l'application), chemin du dossier, bouton « Ouvrir le dossier » (créé s'il manque), état de chaque fichier au démarrage (introuvable, chargé, échec avec le message), bouton « Recharger l'application » quand l'interrupteur change.
- `styles.css` : un `<link>` ajouté après les styles de l'application, demandé avant le montage. `init.js` : importé comme module ES une fois l'application montée ; une erreur est affichée dans les réglages et la console, l'application continue.
- Côté natif : schéma `userfiles` (`desktop/src-tauri/src/user_files.rs`) qui sert exactement ces deux fichiers, jamais mis en cache ; commandes `user_files_info` (toutes les fenêtres) et `user_files_open_dir` (fenêtre principale). Le schéma est ajouté à `script-src` et `style-src` de la CSP (`desktop/scripts/tauri_config.mjs`).
- La version web n'embarque rien de tout cela.
- Créés : `desktop/src-tauri/src/user_files.rs`, `web/src/helpers/user_files.ts`, `web/src/helpers/desktop_user_files.ts`, `web/src/helpers/user_files_loader.ts`, `web/src/stores/user_files.ts`, `web/src/components/settings/user_files/UserFilesSection.vue` et leurs tests.
- Modifiés : `desktop/src-tauri/src/lib.rs`, `desktop/src-tauri/build.rs`, `desktop/scripts/tauri_config.mjs` (+ tests), `web/src/main.ts`, `web/src/pages/app/SettingsPage.vue`, `web/src/locales/{fr,en}/settings.json`, `desktop/README.md`.
- Pas de test Playwright : la section et le chargement n'existent que dans l'application de bureau, que Playwright ne pilote pas (comme le serveur local, #109).
