# 2026-12-16 — Application de bureau : le cookie de session quitte le fichier en clair

Phase 14 (SPEC §8.10), issue #113.

## Comportement

- Les appels de la SPA au serveur ne passent plus par `tauri-plugin-http`, qui enregistrait son pot de cookies (cookie de session de 90 jours compris) dans un fichier `.cookies` en clair du dossier de cache de l'application. Ils passent par une commande de l'application, `api_fetch`, qui envoie la requête côté Rust (client `reqwest`).
- Les cookies du serveur restent côté natif : la webview ne voit jamais le cookie de session. Les réponses qu'elle reçoit ne gardent que le cookie `XSRF-TOKEN`, d'où la SPA tire le jeton CSRF comme avant.
- Sur macOS, le cookie de session est conservé entre deux lancements dans le **trousseau** (mot de passe générique, service = identifiant de l'application, compte `session-cookies`). L'entrée est réécrite quand les cookies changent (connexion, déconnexion, nouvelle session) et à la fermeture ; elle est supprimée quand il ne reste aucun cookie persistant (déconnexion, session expirée par le serveur).
- Sur Windows et Linux, le cookie de session reste en mémoire seulement pour l'instant : il faut se reconnecter à chaque lancement.
- Le fichier `.cookies` laissé par les versions précédentes est supprimé au démarrage.
- Seul le serveur pour lequel l'application est construite est joignable : la SPA donne un chemin, jamais une URL ; le côté natif ajoute l'origine du serveur (`plugins.server.origin` de la configuration générée), refuse tout chemin qui en sortirait et ne suit aucune redirection. Les en-têtes `Cookie`, `Host`, `Origin`, `Content-Length` et `Connection` donnés par la SPA sont ignorés.
- Format des échanges : la requête est un message binaire (longueur sur 4 octets, en-tête JSON, corps brut), pour que les pièces jointes et l'export passent tels quels. La commande renvoie l'en-tête de la réponse dès que le serveur l'a envoyé ; le corps suit sur un canal Tauri, morceau par morceau en octets bruts, ce qui permet un flux de longue durée (flux temps réel `text/event-stream`).
- Une requête annulée (`AbortSignal`) ou un corps abandonné est arrêté côté natif (commande `api_fetch_cancel`) ; une page rechargée ou une fenêtre fermée arrête toutes ses requêtes.
- Tant que l'application n'est pas signée (#115), macOS peut demander une fois le mot de passe du trousseau après une mise à jour.

## Fichiers

- Créés : `desktop/src-tauri/src/server_api.rs` (commandes `api_fetch` et `api_fetch_cancel`, format des messages, contrôle de l'origine, suppression de l'ancien fichier), `desktop/src-tauri/src/session_jar.rs` (pot de cookies, stockage trousseau macOS), `web/src/api/native_fetch.ts` et son test.
- Modifiés : `desktop/src-tauri/Cargo.toml` (retrait de `tauri-plugin-http`, ajout de `reqwest`, `cookie_store`, `tokio` (déjà présent par Tauri), `keyring-core`, `apple-native-keyring-store`), `desktop/src-tauri/src/lib.rs`, `desktop/src-tauri/build.rs`, `desktop/scripts/tauri_config.mjs` (permissions `allow-api-fetch` et `allow-api-fetch-cancel` à la place de `http:default`, clé `plugins.server.origin`), `web/src/api/transport.ts`, `web/package.json` (retrait de `@tauri-apps/plugin-http`), `desktop/README.md`, `CLAUDE.md`.
