# 2026-12-22

## Téléphone : éditeur plus simple (#55)

- Barre de l'éditeur sur une ligne : retour, aperçu, plan et « ⋯ ». Note précédente ou suivante, côte à côte, mode sans distraction et options d'affichage passent dans « ⋯ » (`usePhoneEditorActions`). Le menu défile s'il est trop long et reste dans l'écran.
- « Détails » : une ligne résume le carnet, le statut et les tags. Elle se déplie pour les modifier et voir la date. Repliée au départ, puis mémorisée sur l'appareil (`layout.noteDetails`).
- Clavier ouvert : la place de la barre d'édition et du clavier est réservée sous le texte, et la ligne du curseur est ramenée à l'écran (`revealCursor`).
- Champs et éditeur à 16 px sur téléphone tactile, pour que Safari ne zoome plus sur la page.
- Fichiers créés : `EditorOptionsFields.vue`, `NoteFields.vue`, `PhoneNoteDetails.vue`, `usePhoneEditorActions.ts`.
- Tests : Vitest et Playwright `e2e/mobile.spec.ts`.
