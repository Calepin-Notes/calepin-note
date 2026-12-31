# 31/12/2026 : limites des offres gratuite et Pro (issue #502)

Le serveur connaît maintenant l'offre `pro` et applique ses limites. Personne ne peut encore la prendre : le paiement est l'issue #503. **Rien ne change pour les comptes existants.**

| Limite | Gratuit | Pro |
| --- | --- | --- |
| Jetons MCP | 2 (comptes créés après l'ouverture de l'offre) | sans limite |
| Taille d'une image | 1 Mo | 10 Mo |
| Espace des images | 50 Mo | 2 Go |
| Versions gardées par note | 50 | 500 |

- **Jetons MCP** : nouvelle colonne `users.unlimited_access_tokens`, vraie par défaut. Les comptes d'avant l'ouverture de l'offre gardent des jetons sans limite ; l'issue #503 passera le défaut à faux.
- **Images** : la limite suit l'offre partout (envoi, outil MCP `add_attachment`, serveur local de l'app de bureau, réduction avant envoi). Le profil renvoie `attachmentLimits` (`maxFileBytes`, `storageQuotaBytes`) ; sans ce champ (ancien serveur, ancien cache), l'app applique les limites gratuites.
- **Profil** : `plan` donne l'offre en cours, donc `free` dès que l'offre Pro est terminée.
- **Fin de l'offre Pro** : aucune note ni image n'est supprimée, seuls les nouveaux ajouts au-delà des limites sont refusés. L'historique revient à 50 versions par note après 30 jours, à la prochaine modification de la note ou par le job `PurgeExcessRevisions` (chaque nuit à 4 h 15, `node ace revisions:purge-excess`).
- **Migration** : `1799000100000_add_pro_plan.ts` (offre `pro`, images jusqu'à 10 Mo, colonne des jetons). Le retour arrière garde la contrainte de 10 Mo : sinon, une image de plus de 1 Mo déjà stockée ne pourrait plus être modifiée ni supprimée.
- **App déjà ouverte** : un changement d'offre et ses limites s'appliquent sans recharger la page (`adoptAccount()`).
- **Images en base64** : `isBase64()` ne sature plus la pile au-delà de 3 Mo ; `add_attachment` et le serveur local acceptent bien 10 Mo.
- **Export ZIP** : le délai de téléchargement d'une image dépend de sa taille (30 s, plus une seconde par 32 Ko).
- **Export du compte** : `plan` y donne aussi l'offre en cours.
- **Outil MCP `read_attachment`** : au-delà de 3,5 Mo, il renvoie les métadonnées avec `image_omitted: true`, car les modèles refusent une image aussi lourde.
- **Profil en cache** : une offre inconnue de l'app ne déconnecte plus l'utilisateur hors ligne ; elle est lue comme gratuite, avec les limites gardées en cache.
- Contrat avec le futur module de paiement : `server/app/billing/README.md`.
