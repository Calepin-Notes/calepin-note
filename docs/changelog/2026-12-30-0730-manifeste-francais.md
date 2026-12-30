# 2026-12-30 : application installée en français

Issue #25.

- Une installation faite pendant que l'application est en français prend un manifeste en français (`manifest.fr.webmanifest` : description et langue). La langue est celle **choisie dans l'application**, pas celle du navigateur ; en anglais, rien ne change (`manifest.webmanifest`).
- Les deux manifestes ont le même `id` (`/`), la même adresse de départ et les mêmes icônes : une application déjà installée reste la même, ni dupliquée ni perdue.
- L'application change le lien vers le manifeste à l'ouverture et à chaque changement de langue. Le manifeste français est dans le précache : il marche hors ligne. Content-Security-Policy inchangée.
- Les membres `*_localized` (Chrome et Edge 148) ne sont pas utilisés : ils suivent la langue du navigateur.

Fichiers créés : `web/build/manifest_plugin.ts`, `web/src/helpers/manifest_link.ts`.
