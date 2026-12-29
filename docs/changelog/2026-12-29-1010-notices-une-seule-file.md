# 2026-12-29 : une seule file de notices (#303)

Les messages courts de l'application avaient quatre composants, trois emplacements et deux aspects. Ils passent maintenant par une seule file, affichée au même endroit sur tous les écrans.

- **File** : `useNoticesStore()` (`web/src/stores/notices.ts`). `show({ key, text, tone, detail, action, duration })` ; un message remplace le précédent de même `key`, les autres s'empilent dans l'ordre. Durée de 4 s par défaut, `null` pour rester jusqu'à la fermeture. Le survol ou le focus de son bouton suspend le départ d'un message.
- **Emplacement** : `NoticeStack.vue`, monté une fois dans `App.vue`, en bas au centre, au-dessus du bouton « Nouvelle note » sur téléphone. Le bandeau de mise à jour (`UpdateBanner`) y prend place, il ne recouvre plus les autres messages. Deux régions pour les lecteurs d'écran : erreurs annoncées tout de suite, le reste poliment.
- **Aspect** : `BaseNotice` seul, sombre dans tous les thèmes ; une erreur porte une icône et peut replier un détail technique.
- **Ce qui change à l'écran** : une image refusée et un export raté ne s'affichent plus dans un cadre à part (en bas à droite, ou au-dessus de la note, qu'il décalait) ; la fin d'un export est dite à l'écran, elle ne l'était qu'aux lecteurs d'écran.
- Supprimés : `CopyNotice`, `AttachmentNotice`, `PluginNotice`, `ExportNotice`, `TrashNotice`. L'API des plugins (`api.ui.notify`) ne change pas.
- Reste à part : la carte « Quoi de neuf » après une mise à jour, propre à l'écran des notes.
- Catalogue `/design-system` et brief (§6) à jour. Tests : `notices.spec.ts`, `NoticeStack.spec.ts`, `BaseNotice.spec.ts`, et `e2e/notices.spec.ts`.
