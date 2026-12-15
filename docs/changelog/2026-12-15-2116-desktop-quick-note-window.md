# 2026-12-15 — Application de bureau : la note rapide s'ouvre dans sa propre fenêtre

Phase 14 (SPEC §8.10), issue #186, suite de #105 et #107.

## Comportement

- Le raccourci global de note rapide (Cmd+Option+Maj+N sur macOS, Ctrl+Alt+Maj+N ailleurs) ouvre désormais une nouvelle note dans une fenêtre à elle (route `/note-window`), comme Cmd/Ctrl+Maj+N dans la SPA, au lieu de l'ouvrir dans la fenêtre principale.
- La fenêtre principale n'est plus affichée par ce raccourci : elle reste visible ou masquée comme avant.
- L'application passe au premier plan avec la fenêtre de note, même déclenchée depuis une autre application ou fenêtre principale masquée : la fenêtre créée reçoit explicitement le focus (`set_focus`), l'option `focused` de création ne suffisant pas à activer l'application sur macOS.
- L'entrée « Nouvelle note » du menu de l'icône de la barre système est inchangée : elle ouvre la note dans la fenêtre principale.

## Fichiers modifiés

- `desktop/src-tauri/src/shortcuts.rs` : nouvelle fonction pure `effect` (action du raccourci vers son effet : basculer la fenêtre principale ou ouvrir une fenêtre de note) ; la note rapide passe par `note_window::request(app, None)` ; tests Rust associés.
- `desktop/src-tauri/src/note_window.rs` : `request` est maintenant utilisée (suppression de `allow(dead_code)`) ; focus explicite de la fenêtre créée.
- `desktop/src-tauri/src/tray.rs` : `new_note` redevient privée (seul le menu de la barre système l'utilise).
- `desktop/README.md`, `CLAUDE.md` : description du raccourci mise à jour.
