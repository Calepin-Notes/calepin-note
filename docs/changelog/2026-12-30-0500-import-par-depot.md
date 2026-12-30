# 2026-12-30 : importer en déposant des fichiers et des dossiers

Issue #77.

- **Réglages › Notes › Import** : un cadre en pointillés entoure les boutons de choix ; on y dépose des fichiers, des dossiers ou une archive `.zip`. Les boutons restent, pour le clavier et les écrans tactiles (l'invite à déposer n'y est pas affichée).
- Dossiers lus jusqu'au dernier sous-dossier (`webkitGetAsEntry`), sans ouvrir les dossiers cachés. Mêmes limites, mêmes images et même rapport que les boutons ; un fichier illisible est signalé, les autres sont importés.
- Un dossier déposé seul se comporte comme un dossier choisi (son nom ne crée pas de carnet) ; déposé avec d'autres éléments, il devient un carnet.
- Partout dans l'application, un fichier lâché là où rien ne l'attend ne remplace plus la page par ce fichier.
- **Application de bureau** : la fenêtre principale laisse les dépôts à la page (`dragDropEnabled: false`) ; jusque-là Tauri les gardait pour lui, et sur Windows aucun glisser-déposer ne marchait, même entre notes et carnets.

Fichiers créés : `web/src/import/dropped_files.ts`, `web/src/composables/useImportDrop.ts`, `web/src/helpers/file_drag.ts`.
