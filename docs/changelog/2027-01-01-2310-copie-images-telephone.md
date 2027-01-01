# 2027-01-01 23:10 : les images pas encore envoyées gardées dans l'application de téléphone

Phase 18, suite de la tranche 2 (issue #518). Une image ajoutée hors ligne survit maintenant à l'effacement du stockage de la vue web, comme le texte des notes. Le site et l'application de bureau ne changent pas.

Vérifié ici : tests web et Rust, types iOS, parcours dans un navigateur au format iPhone. **Pas encore vérifié** : iPhone et simulateur (ligne 16 de la liste de `docs/ios-app.fr.md`, avec une photo).

- **Fichiers** : un par image, `outbox/<user_id>/<id>` dans le dossier de données de l'application, écrit une seule fois, après le texte. Commandes `outbox_backup_save_image`, `outbox_backup_load_image` et `outbox_backup_prune_images` (`desktop/src-tauri/src/outbox_backup.rs`), sur téléphone seulement.
- **Contenu** : images en attente ou refusées par le serveur ; les suppressions d'images pas encore envoyées sont aussi dans le fichier JSON (`web/src/db/outbox_backup.ts`).
- **Retour** : une image à la fois, avant le texte ; un retour interrompu reprend à l'ouverture suivante. Une image illisible n'empêche pas le reste de revenir.
- **Effacement** : dès que l'image est envoyée, et à la déconnexion avec effacement des données locales.
