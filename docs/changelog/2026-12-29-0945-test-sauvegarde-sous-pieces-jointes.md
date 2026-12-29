# 2026-12-29 : test de sauvegarde instable (#397)

- Le test « refuses an attachments root that holds the backups » créait sa sauvegarde dans le dossier même que `tar` archivait : `tar` échoue par moments quand ce dossier change pendant la lecture (« file changed as we read it »).
- La sauvegarde est maintenant écrite à côté des fichiers, puis le dossier des pièces jointes est remonté d'un niveau avant la restauration : le refus testé est le même, sans la course.
- Aucun changement de comportement : le service de sauvegarde n'est pas modifié.
