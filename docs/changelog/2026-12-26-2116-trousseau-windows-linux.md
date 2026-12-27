# 2026-12-26

## Bureau : session, jeton local et clés d'IA conservés sur Windows et Linux (#197)

- L'application de bureau garde ses secrets dans le coffre du système sur Windows (Gestionnaire d'identification) et Linux (Secret Service : GNOME Keyring, KWallet…), comme elle le faisait dans le trousseau macOS : le cookie de session (plus besoin de se reconnecter à chaque lancement), le jeton du serveur HTTP local (il ne change plus à chaque lancement) et les clés de l'assistant IA (jusque-là dans `localStorage` sur ces systèmes ; elles passent dans le coffre au premier lancement).
- Windows : un identifiant contient 2 560 octets au plus. Un secret plus long est découpé en plusieurs identifiants numérotés, avec une empreinte SHA-256 pour ne jamais relire un enregistrement interrompu. Les identifiants restent sur l'appareil (ils ne suivent pas un profil itinérant).
- Linux sans Secret Service : comportement inchangé, la session et le jeton vivent en mémoire et les clés d'IA restent dans le stockage de la vue web.
- macOS : aucun changement, mêmes éléments du trousseau.
- Fichier créé : `desktop/src-tauri/src/keychain.rs` (code du trousseau sorti de `session_jar.rs`). Dépendances : `windows-native-keyring-store`, `zbus-secret-service-keyring-store`.
