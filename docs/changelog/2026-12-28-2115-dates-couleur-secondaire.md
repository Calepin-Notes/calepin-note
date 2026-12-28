# 2026-12-28 : dates de la liste dans la couleur de texte secondaire (#314)

- La date d'une note est en `cocoa-soft` dans tous les états (au repos, au survol, sélectionnée) et dans tous les thèmes. Elle était dans la couleur d'accent, et se lisait comme un lien en Nord et Solarized.
- L'épingle d'une note et la marque du carnet par défaut passent aussi en `cocoa-soft` : l'accent reste réservé aux actions et à la sélection (`docs/brand-brief.md`).
- Composants : `NoteListItem.vue`, `NotebookTreeItem.vue`. Aucun jeton de couleur ne change.
- Test ajouté : `web/e2e/note_list_colors.spec.ts`.
