# 2026-12-30 : déposer une image dans une fenêtre de note (bureau)

Issue #461.

- **Application de bureau, macOS et Windows** : une image déposée dans l'éditeur d'une fenêtre de note (Cmd/Ctrl+Maj+N) s'ajoute à la note, comme dans la fenêtre principale. Jusque-là Tauri gardait le dépôt pour lui et rien ne se passait (`disable_drag_drop_handler()` dans `desktop/src-tauri/src/note_window.rs`, seule fenêtre ouverte depuis Rust ; un test l'exige pour toute fenêtre à venir).
- **Linux** : un fichier déposé dans l'application ne remplace plus la page, dans la fenêtre principale comme dans une fenêtre de note. WebKitGTK présente le fichier comme un lien, que la garde contre les dépôts perdus ne reconnaissait pas ; elle arrête désormais aussi les liens déposés là où rien ne les attend, y compris dans le navigateur. Un lien déposé dans un champ ou dans l'éditeur s'y écrit comme avant.
- Reste sous Linux : WebKitGTK ne donne pas le fichier à la page, l'image déposée n'est donc pas ajoutée (la coller ou la choisir avec `/image`).

Fichier créé : `web/e2e/file_drop.ts` (dépôt de fichiers réels dans les tests Playwright).
