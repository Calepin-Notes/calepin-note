# 2026-12-24 : purge des images qui ne servent plus

## Serveur (issues #68 et #72)

- Chaque nuit à 4 h (heure de Paris), le worker supprime les pièces jointes que plus rien ne cite depuis 30 jours. Comptent comme référence : les notes (corbeille comprise), les révisions de leur historique et les modèles du compte.
- La première nuit ne fait que dater les images inutilisées (`attachments.unreferenced_since`, colonne interne jamais envoyée aux apps). Une image citée de nouveau repart de zéro.
- Les autres appareils retirent leur copie au tirage suivant. Le fichier est effacé 30 jours après la suppression ; un fichier sans ligne en base (envoi interrompu) après 24 heures.
- Effacer à la main la référence d'une image dans l'éditeur ne supprime rien tout de suite : la purge s'en charge, et annuler reste possible.
- Une image ajoutée par un agent (`add_attachment`) mais montrée dans aucune note est aussi concernée ; la description de l'outil le dit.
- Commande `node ace attachments:purge-unused [--days=30]` pour une purge à la main.

## Fichiers créés

- `server/app/services/attachment_purge_service.ts`, `server/app/jobs/purge_unused_attachments.ts`, `server/commands/attachments_purge_unused.ts`
- `server/app/constants/attachments.ts`, `server/app/types/attachment_purge.ts`
- Migration `add_unreferenced_since_to_attachments_table`
