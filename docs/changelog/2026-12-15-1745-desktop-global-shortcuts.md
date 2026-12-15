# 2026-12-15 — Application de bureau : raccourcis globaux

Tranche de la phase 14 (SPEC §8.10), issue #105 : deux raccourcis système, actifs même quand l'application est en arrière-plan ou sa fenêtre masquée.

## Raccourcis

| Raccourci (macOS / Windows, Linux) | Action |
| --- | --- |
| Cmd+Maj+Espace / Ctrl+Maj+Espace | Afficher ou masquer la fenêtre |
| Cmd+Option+Maj+N / Ctrl+Alt+Maj+N | Note rapide |

- Afficher/masquer : la fenêtre n'est masquée que si elle est au premier plan avec le focus ; derrière une autre application, réduite ou masquée, elle revient au premier plan.
- Note rapide : même chemin que l'élément « Nouvelle note » de l'icône de la barre système (fenêtre ramenée, puis événement `tray:new-note` qui lance la commande `note.new` sur l'écran des notes). La fenêtre de note séparée (#107, Cmd/Ctrl+Maj+N) n'aura qu'à modifier `quick_note` dans `shortcuts.rs`.
- Raccourcis fixes (la SPEC ne demande pas de réglage), choisis pour ne pas recouvrir Cmd/Ctrl+Maj+N (#107) ni les raccourcis de la SPA (`mod+alt+n` y crée une note).
- Le menu de l'icône de la barre système affiche chaque raccourci actif à côté de l'élément correspondant.

## Enregistrement

- Greffon officiel `tauri-plugin-global-shortcut` 2 (cibles bureau seulement), installé et utilisé uniquement côté Rust : la webview ne reçoit aucune permission `global-shortcut:*` (vérifié par un test de configuration).
- Un raccourci déjà pris par une autre application est ignoré (message sur la sortie d'erreur) et l'application démarre sans lui ; si le greffon ne peut pas démarrer du tout (pas de serveur X sous Linux), l'application tourne sans raccourcis.
- `rust-version` du crate passée à 1.90 (minimum du greffon).

## Fichiers

- Créé : `desktop/src-tauri/src/shortcuts.rs`.
- Modifiés : `desktop/src-tauri/src/lib.rs`, `desktop/src-tauri/src/tray.rs` (`new_note` public, `show_shortcuts`), `desktop/src-tauri/Cargo.toml`, `Cargo.lock`, `desktop/scripts/tauri_config.mjs` (commentaire), `desktop/scripts/tauri_config.test.mjs`, `web/src/helpers/desktop_tray.ts` (commentaire), `desktop/README.md`.

## Tests

- Rust (`cargo test`) : raccourcis par défaut valides et distincts, aucun ne recouvre Cmd/Ctrl+Maj+N ni Cmd/Ctrl+Alt+N, correspondance raccourci → action, action déclenchée à l'appui seulement, règle afficher/masquer (focus, réduite, masquée), un raccourci refusé n'empêche pas d'enregistrer les autres.
- `node --test` : aucune permission `global-shortcut:*` pour la webview ; nom du produit absent de `shortcuts.rs` et `labels.rs`.
- Lancement réel sur macOS (build de debug) : démarrage sans erreur d'enregistrement.

## Non vérifié

- Appui réel sur les raccourcis (macOS, Windows, Linux) : à essayer à la main ; l'environnement de développement n'autorise pas l'envoi de touches simulées, et Docker n'a pas accès au registre pour un essai Linux sous Xvfb.
- Affichage des raccourcis dans le menu de l'icône sous Linux (StatusNotifierItem) et Windows.
