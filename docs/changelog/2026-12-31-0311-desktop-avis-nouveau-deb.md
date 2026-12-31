# 31/12/2026 : l'application installée par le `.deb` signale une nouvelle version (issue #284)

L'application de bureau se met à jour seule sur macOS, sous Windows et en AppImage, mais pas quand elle vient du `.deb` : installer un paquet demande un mot de passe. Elle prévient désormais quand une version plus récente existe.

- **Avis** : une petite carte dans le coin de l'écran des notes, « Calepin Notes X.Y.Z est disponible », avec le lien vers le `.deb` de la dernière version, ouvert dans le navigateur. Elle rappelle d'installer le paquet, puis de quitter et rouvrir l'application. Elle n'apparaît jamais par-dessus l'assistant, la visite ou les nouveautés.
- **Fermeture** : fermer la carte fait taire cette version sur cet appareil (`localStorage`, `desktop.dismissedUpdate`) ; la version suivante est annoncée.
- **Vérification** : côté natif (`desktop/src-tauri/src/updates.rs`), 30 s après le lancement puis toutes les 6 h, dans le flux `latest.json` existant ; rien n'est téléchargé. Hors ligne ou en cas d'échec, rien ne s'affiche et la vérification reprend au passage suivant.
- **Portée** : seulement le `.deb`, et seulement les builds de publication, qui portent l'adresse du flux. macOS, Windows, l'AppImage, un build local et le web ne changent pas.
- **Entre le natif et l'interface** : commande `available_package` (fenêtre principale seulement) et événement `updates:package-available`. La CSP ne change pas.
- **Fichiers créés** : `web/src/components/app/PackageUpdateNotice.vue`, `web/src/components/app/CornerNotice.vue` (carte partagée avec `WhatsNewNotice.vue`), `web/src/composables/useAvailablePackage.ts`, `web/src/stores/desktop_update.ts`, `web/src/helpers/desktop_update.ts`, `web/e2e/desktop_update.spec.ts`.
