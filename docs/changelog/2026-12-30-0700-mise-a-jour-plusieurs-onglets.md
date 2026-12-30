# 2026-12-30 : mise à jour plus douce pour les autres onglets

Issue #26.

- Quand un onglet active une nouvelle version, **lui seul se recharge**. Les autres restent ouverts, avec le texte en cours, et affichent « L'application a été mise à jour dans un autre onglet » avec un bouton « Recharger » : le brouillon est enregistré avant le rechargement.
- Une partie de l'application qui ne se charge plus (fichier de l'ancienne version supprimé, après les nouvelles tentatives) affiche un message et le même bouton, au lieu d'un clic sans effet. Rien n'est proposé hors ligne, où recharger ferait perdre l'application.
- **Base locale** : quand une version plus récente change le schéma, l'ancien onglet enregistre d'abord ses dernières saisies (2 secondes au plus, pour ne jamais bloquer la montée de version), puis ferme la base pour de bon et demande de recharger. Jusque-là, Dexie la rouvrait à la requête suivante et l'ancien code pouvait y écrire des lignes à l'ancien format.
- Une base déjà passée à un schéma plus récent est refusée par une ancienne version (`LocalDatabaseOutdatedError`), avec la même demande de recharger. Conséquence pour l'exploitant : après une montée de schéma, revenir à une version antérieure de l'application bloque les appareils déjà passés à la nouvelle, jusqu'à la version suivante.
- Les onglets encore ouverts sur une version antérieure à celle-ci gardent l'ancien comportement une dernière fois.
