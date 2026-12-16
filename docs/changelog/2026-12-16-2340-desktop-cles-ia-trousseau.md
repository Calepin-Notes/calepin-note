# 2026-12-16

## Bureau : clés de l'assistant IA dans le trousseau du système (#111)

- Dans l'application de bureau, les clés des fournisseurs d'IA ne sont plus gardées dans le stockage de la vue web (`localStorage`) mais dans le trousseau macOS : un élément par compte (compte `assistant-keys:<userId>`, service = identifiant de l'application), contenant les clés en JSON (une par fournisseur). Elles ne partent toujours vers aucun serveur de l'application.
- Commandes natives `assistant_keys_load`, `assistant_keys_save` et `assistant_keys_clear` (`desktop/src-tauri/src/assistant_keys.rs`) : identifiant d'utilisateur vérifié (lettres, chiffres et tirets, 64 caractères au plus, il ne peut désigner ni le cookie de session ni le jeton du serveur local), valeur limitée à un objet JSON de 32 Kio. La fenêtre principale peut lire, enregistrer et effacer les clés ; une fenêtre de note peut seulement les lire.
- Côté SPA, `useKeychainRef` (`web/src/composables/useKeychainRef.ts`) lit les clés à l'ouverture du compte, les enregistre à chaque changement et efface l'élément lors d'une déconnexion avec effacement des données locales ou d'une suppression de compte. Pendant la lecture du trousseau, rien n'est écrit. Les clés laissées dans `localStorage` par une version précédente passent dans le trousseau au premier lancement, puis quittent `localStorage`.
- Sans trousseau utilisable (Windows et Linux pour l'instant, #197), les commandes répondent `no_keychain` et les clés restent dans le stockage de la vue web, comme dans l'application web. Si le trousseau refuse l'accès, les clés restent en mémoire et ne sont jamais écrites en clair.
- Réglages › Assistant IA : l'avertissement indique que la clé est conservée dans le trousseau du système quand c'est le cas (`assistant.settings.warningKeychain`, fr et en).
- Fichiers créés : `desktop/src-tauri/src/assistant_keys.rs`, `web/src/helpers/desktop_keychain.ts`, `web/src/composables/useKeychainRef.ts` et leurs tests.
