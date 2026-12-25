# 2026-12-24 : images en attente ou refusées, visibles et relançables

## Application (issue #71)

- L'indicateur de synchronisation dit combien d'images restent à envoyer, à la place de la date de dernière synchronisation.
- Quand le serveur refuse une image (espace plein, note jamais arrivée…), un bouton « n images n'ont pas pu être envoyées » ouvre la liste : nom du fichier et titre de la note. « Réessayer » les remet dans la file et lance l'envoi tout de suite.
- Sur téléphone, le bouton de synchronisation porte la marque d'attention et annonce ces images.
- Une image dont la note est supprimée, ou que plus aucune note ni aucun modèle ne montre, n'est pas listée.
- Les images refusées sont annoncées aux lecteurs d'écran, de nouveau si « Réessayer » échoue. Une longue liste défile au clavier, comme celle des éléments non synchronisés.
- Correction : dans la barre latérale, la liste des éléments non synchronisés s'ouvrait sous le bas de l'écran ; elle s'ouvre maintenant sur place, comme celle des images.

## Code

- `AttachmentUploader.retry()`, `failedUploads` (remplace `failedCount`) et `retryFailed()` dans le store `attachments`, `describeFailedUploads()` dans `helpers/attachment_upload.ts`.
- Fichiers créés : `web/src/components/app/FailedUploads.vue`, `web/src/components/app/SyncIssues.vue` (bouton et panneau, partagés avec `SyncFailures.vue`).
