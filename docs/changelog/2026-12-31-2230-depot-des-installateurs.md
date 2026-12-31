# 2026-12-31 : les installateurs ont leur propre dépôt public (#509)

But : pouvoir rendre privé le dépôt du code sans couper les téléchargements ni les mises à jour.

- `brand.downloadsRepository` (`Calepin-Notes/calepin-releases`) remplace `brand.repository` : boutons du site, « Toutes les versions », avis du `.deb` et flux des mises à jour y mènent.
- `release.yml` : le job `verify` s'arrête, avant tout déploiement, si ce dépôt n'existe pas, n'est pas public ou refuse le jeton `DOWNLOADS_REPO_TOKEN`. Le job `release` y publie les installateurs, sans la liste des commits, puis publie aussi dans le dépôt du code, dont les applications jusqu'à la 0.6.0 lisent encore le flux.
- Page d'accueil du nouveau dépôt et guide d'installation : `docs/downloads-repository/`.
- Site : le lien « Code source » du pied de page est retiré.
- Installation à faire une fois : `docs/release.fr.md`, « Dépôt des installateurs ».

**À faire avant la prochaine release** : créer le dépôt, y copier la release actuelle et ajouter le jeton.
