# 2026-12-30 : fichiers déposés dans l'application Linux

Issue #468 (SPEC §8.8 et §8.10).

- **Défaut corrigé** : dans l'application de bureau Linux, une image déposée depuis le gestionnaire de fichiers sur l'éditeur, ou des fichiers et dossiers déposés sur la zone d'import, ne donnaient rien. WebKitGTK cache volontairement ces fichiers à la page.
- L'application note elle-même les chemins déposés, puis la page demande ce qui vient de tomber sur sa fenêtre. L'éditeur, les fenêtres de note séparées et l'import (dossiers et archives compris) marchent comme sur macOS et Windows, qui ne changent pas.
- **Sécurité** : la page ne donne jamais de chemin, seulement le numéro d'un fichier que l'utilisateur vient de déposer. Un glisser parti de l'application est ignoré, un dépôt n'est listé qu'une fois et dans les 10 secondes, les liens symboliques d'un dossier ne sont pas suivis, un fichier remplacé entre-temps ou de plus de 500 Mo est refusé. Tout est oublié au rechargement de la page et à la fermeture de la fenêtre.
- Commandes natives `take_dropped_files` et `read_dropped_file`, autorisées par la capacité `file-drop`, sur Linux seulement.
- L'import lit chaque fichier déposé au moment où il en a besoin, et non tous d'un coup.

Fichiers créés : `desktop/src-tauri/src/file_drop.rs`, `web/src/helpers/desktop_file_drop.ts`, `web/e2e/desktop_file_drop.spec.ts`.
