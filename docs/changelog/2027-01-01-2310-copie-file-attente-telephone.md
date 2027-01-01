# 2027-01-01 23:10 : copie de la file d'attente dans l'application de téléphone

Phase 18, tranche 2 (issue #97). Le système peut effacer le stockage d'une vue web quand la place manque. Les modifications pas encore envoyées sont maintenant aussi gardées dans un fichier de l'application iOS. Le site et l'application de bureau ne changent pas.

Vérifié ici : tests de synchronisation, tests Rust, types iOS, parcours dans un navigateur au format iPhone. **Pas encore vérifié** : iPhone et simulateur (ligne 16 de la liste de `docs/ios-app.fr.md`).

- **Fichier** : un par compte, `outbox/<user_id>.json` dans le dossier de données de l'application, remplacé d'un coup. Commandes `outbox_backup_load`, `outbox_backup_save` et `outbox_backup_clear` (`desktop/src-tauri/src/outbox_backup.rs`), compilées et autorisées sur téléphone seulement.
- **Contenu** : file d'attente, éléments refusés par le serveur, enregistrements visés et leurs versions de base (`web/src/db/outbox_backup.ts`).
- **Retour** : à l'ouverture d'une base nouvelle ou effacée par le système (marque `outbox_backup_followed` absente de `sync_state`), avant le premier cycle. Une modification déjà reçue par le serveur n'est pas appliquée deux fois, et la fusion avec un autre appareil marche encore.
- **Effacement** : quand tout est envoyé, et à la déconnexion avec effacement des données locales.
- **Limite** : les images pas encore envoyées ne sont pas copiées par cette modification (issue #518, traitée ensuite).
- **Secrets** : rien de neuf, la session et les clés de l'assistant IA sont dans le trousseau d'iOS depuis la tranche 1.
- **Protocole** : section « Copie de la file dans un fichier » de `docs/sync-protocol.md`.
