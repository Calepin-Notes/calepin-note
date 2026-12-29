# 2026-12-28 : le texte d'une note commence plus haut (#308)

- Sur ordinateur et tablette, le carnet, le statut et les tags tiennent sur **une seule ligne**, toujours visible et modifiable directement. Leurs libellés restent lus par les lecteurs d'écran. Beaucoup de tags, ou une colonne étroite : la ligne passe à la suivante.
- L'éditeur n'a plus qu'**une rangée d'actions** : le bouton qui masque la liste de notes rejoint les flèches, les modes et le menu. Il reste affiché quand aucune note n'est ouverte.
- À 1280×800, la première ligne du texte passe de y = 408 à y = 222 avec le bandeau de confirmation de l'e-mail, avec la suppression de l'en-tête de l'app (#310).
- Le téléphone garde ses détails repliés (`PhoneNoteDetails.vue`), sans changement.
- Composants : `NoteFields.vue` et `NoteTagEditor.vue` (`inline`), `NotePanel.vue`, `AppShell.vue`.
- Tests : `web/e2e/note_header.spec.ts`.
