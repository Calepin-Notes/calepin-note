# 2026-12-29 19:06 : un tag tapé pendant l'enregistrement du précédent n'est plus perdu (#438)

- **Tags d'une note** : le champ se vide dès l'appui sur Entrée (ou le choix d'une suggestion), et non plus une fois le tag écrit sur l'appareil. Ce qui était tapé entre-temps était effacé. Si l'écriture échoue, le nom revient dans le champ, sauf si autre chose y a été tapé (`web/src/components/notes/NoteTagEditor.vue`).
- **Tests** : `NoteTagEditor.spec.ts`, et `web/e2e/tags_typed_in_a_row.spec.ts` (deux tags tapés à la suite, relus après rechargement).
