# 2026-12-29 21:00 : l'envoi des images attend ce que le serveur demande (#426)

Après un gros import, le serveur peut répondre « trop de requêtes » (429) à l'envoi des images. L'app ne faisait attendre que l'image refusée et passait à la suivante, refusée à son tour, sans lire l'en-tête `Retry-After`. La synchronisation des notes le respectait déjà (#16), pas les images.

- **Un 429 arrête la passe** : la limite est par utilisateur, les images suivantes seraient refusées aussi. La file reprend après l'attente demandée, bornée entre 2 s et 5 min, ou après le délai exponentiel habituel sans l'en-tête.
- **Rien ne raccourcit cette attente**, ni le retour du réseau, ni une nouvelle image, ni la fin du délai propre à une autre image. « Réessayer » sur une image refusée relance tout de suite.
- **Les images restent à envoyer** : un 429 n'en marque aucune en échec, même répété. Une suppression refusée par un 429 reste aussi dans la file.
- Le délai propre à une image ne relance plus la file quand elle attend déjà (réseau coupé compris) : la passe suivante la reprend.
- **App de bureau comprise**, un test le garantit.

Helpers : `askedWaitMs()` (`web/src/helpers/retry_after.ts`), commun à `api/client.ts` et `api/attachments.ts` ; `stopsUploadPass()` (`web/src/helpers/attachment_upload.ts`). Protocole : `docs/sync-protocol.md`, « Pièces jointes ».
