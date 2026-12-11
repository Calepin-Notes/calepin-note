# 2026-12-11 : partage d'une note par lien public, côté web (SPEC §8.8, #140)

## Partager depuis l'application

- Entrée « Partager… » dans le menu d'actions de la note ouverte (« ⋯ », Ctrl/Cmd+J), après « Historique des révisions », et commande « Partager la note » (`note.share`, sans raccourci par défaut) dans la palette et la liste des raccourcis. Une note dans la corbeille n'a ni l'entrée ni la commande.
- Dialogue « Partager cette note » :
  - note non partagée : une phrase d'explication et « Créer un lien public » ;
  - note partagée : le lien complet (`sharedNoteUrl(window.location.origin, slug)`), bouton de copie (notice « Lien copié »), « Ouvrir » (nouvel onglet), « Révoquer le lien » avec une étape de confirmation ;
  - hors ligne : création et révocation désactivées avec un message ; serveur injoignable ou demande refusée : message d'erreur, rien n'est modifié. Ces deux actions ne passent jamais par l'outbox.
- Avant de créer le lien, le brouillon ouvert est enregistré et un cycle de synchronisation est lancé, pour que la note existe sur le serveur.
- La ligne répondue par `POST /api/notes/:id/share` est rangée tout de suite dans Dexie ; après `DELETE`, la ligne locale est marquée révoquée, puis un tirage la remplace par celle du serveur. Les autres appareils reçoivent l'état par le tirage.
- Indicateur « Partagée » (pastille avec icône de lien) dans la liste des notes et sous l'en-tête de la note ouverte, tant que la note a un lien actif (`revoked_at === null && deleted_at === null`) et n'est pas dans la corbeille.

## Page publique `/s/:slug`

- Route `shared-note`, hors garde d'authentification (`meta.public`) : la garde ne charge même pas la session. La page n'utilise aucun store Pinia, n'ouvre ni la base Dexie du compte ni le moteur de synchronisation ; elle lit seulement `GET /api/shared/:slug`.
- Affiche, en lecture seule : le titre (« Sans titre » s'il est vide), la date de dernière mise à jour, le corps rendu par le moteur de l'aperçu (`renderMarkdown` puis DOMPurify, sans nouveau chemin HTML), un pied de page avec le symbole et le nom de la marque (`brand.ts`) et le sélecteur de langue. Comme l'export HTML, le titre est affiché au-dessus du corps sans dédoublonner un éventuel `# titre` en tête.
- Images `attachment:<uuid>` : chargées depuis `GET /api/shared/:slug/attachments/:id`, sans rôle de bouton ni visionneuse. Cases de tâches désactivées. Liens vers d'autres notes (`calepin://note/…`) rendus en texte simple. Extraits GitHub désactivés (ils demandent la session et le cache du compte) : le lien reste un lien.
- États : chargement, lien introuvable (404 ou slug mal formé, sans appel au serveur dans ce second cas), erreur réseau avec « Réessayer ».
- `<meta name="robots" content="noindex, nofollow">` posé tant que la page est affichée ; le titre du document est celui de la note. Langue : celle du navigateur (détection existante), posée aussi sur `<html lang>` ; thème : celui de l'appareil, qui suit le système par défaut.
- Service worker : aucune modification. `/s/*` reçoit la coquille de l'application (repli de navigation), `/api/shared/*` n'est ni mis en cache ni servi par le repli (aucun `runtimeCaching`) ; un test le vérifie.

## Données locales et synchronisation

- Dexie version 9 : table `shared_notes` (`id, note_id`), vide à la migration.
- Le tirage envoie `include_shares=1` et range les lignes `shared_notes` telles quelles (sans base ni outbox).
- `ensurePullBackfill` (remplace `ensureAttachmentsBackfill`) : un appareil qui avait déjà tiré avant ce drapeau remet son curseur à 0 une seule fois (`shares_backfilled` dans `sync_state`), comme pour les pièces jointes.

## Fichiers

- Données : `web/src/db/shared_notes.ts`, `web/src/api/shares.ts`, `web/src/stores/shares.ts`, `web/src/helpers/shared_notes.ts`, miroir `sharedNotes` dans le store `library`.
- Interface : `web/src/components/share/{NoteShareDialog,SharedBadge,SharedNoteBody}.vue`, `web/src/pages/shared/SharedNotePage.vue`, `web/src/composables/{useNoteShare,useOnline,usePublicSharedNote,useNoIndexPage}.ts`, `web/src/helpers/preview_dom.ts` (copie de code et ancres partagées avec l'aperçu, mise en lecture seule du corps public), messages `web/src/locales/{fr,en}/share.json`.
- Tests : Vitest pour chaque fichier ci-dessus, parcours Playwright `web/e2e/share.spec.ts` ; l'analyse axe est extraite dans `web/e2e/axe.ts`.
