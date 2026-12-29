# 2026-12-29 19:32 : sauvegarde refusée dans le dossier des pièces jointes (#430)

- **Sauvegardes** : `BackupService.create` (job nocturne et `backup:run`) refuse, avant d'écrire quoi que ce soit, un `BACKUP_DIR` égal à `ATTACHMENTS_DIR` ou placé dedans, liens symboliques résolus. Chaque sauvegarde y contenait les précédentes, `tar` échouait parfois en archivant le dossier où il écrivait, et la restauration refusait déjà cette disposition. Nouvelle erreur `BackupInsideAttachmentsError`, qui nomme les deux variables.
- **À faire si vous êtes concerné** : déplacer `BACKUP_DIR` hors de `ATTACHMENTS_DIR` ; d'ici là, aucune sauvegarde n'est faite. Le `docker-compose.prod.yml` fourni utilise deux volumes séparés et n'est pas concerné.
- **Tests** : `backup_service.spec.ts` (dossier placé dedans, dossier identique, lien symbolique, commande `backup:run`) et `restore_root.spec.ts` (`isWithin`).
