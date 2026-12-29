# 2026-12-29 : titre tapé juste après « Nouvelle note » (#409)

- « Nouvelle note » attendait que la note soit écrite sur l'appareil avant de l'ouvrir. Pendant ce temps (10 à 40 ms, plus sur une machine chargée), la note précédente restait affichée et modifiable : un titre tapé aussitôt **remplaçait celui de la note précédente**, ou disparaissait si le champ se verrouillait entre-temps (#279).
- La nouvelle note s'ouvre maintenant au clic, vide et prête à la saisie, pendant que son écriture se fait. Si l'appareil refuse l'écriture, la note précédente reprend sa place.
- Une note créée depuis un statut reçoit ce statut dans la même écriture, au lieu d'une seconde.
- `web/src/stores/notes.ts` (`begin()` : la note et sa promesse d'écriture), `web/src/stores/navigation.ts` (`openNew()`), `web/src/composables/useNoteActions.ts`.
- Tests : `NotePanel.spec.ts`, `navigation.spec.ts`, `useNoteActions.spec.ts`, parcours Playwright `web/e2e/new_note_typing.spec.ts`.
