# 2026-12-28 : la mise à la corbeille s'annule, et une note de la corbeille se restaure d'un clic

- Mettre une ou plusieurs notes à la corbeille affiche « Note mise à la corbeille » avec « Annuler », pendant 10 s (le délai s'arrête tant que le pointeur ou le focus est sur le bouton). Annuler restaure les notes et rouvre celle qui était ouverte.
- La note ouverte laisse la place à la suivante de la liste, à défaut à la précédente, sinon à l'état vide. Dans une fenêtre de note (application de bureau), sans liste, la note reste affichée.
- Le brouillon est enregistré avant la mise à la corbeille : la note y garde son dernier titre et son dernier texte.
- Une note de la corbeille porte un bandeau avec la date et un bouton « Restaurer » (il n'était que dans le menu « ⋯ »).
- Nouveaux fichiers : store `stores/trash.ts`, helper `helpers/next_note.ts`, `TrashNotice.vue`, `TrashedNoteBanner.vue`, et `BaseNotice.vue` / `BaseNoticeButton.vue`, tirés de `CopyNotice` et `PluginNotice` qui les utilisent maintenant (au catalogue).

## Tests

- Vitest : `trash.spec.ts`, `next_note.spec.ts`, `skip_link.spec.ts` et un fichier par composant.
- `web/e2e/trash_undo.spec.ts` : annulation, note suivante, dernière note, titre tapé juste avant, restauration, téléphone.
