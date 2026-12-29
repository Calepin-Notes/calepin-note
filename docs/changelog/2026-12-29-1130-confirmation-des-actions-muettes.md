# 2026-12-29 11:30 : une confirmation pour les actions muettes (#33)

- **« Enregistrer comme modèle »** dit maintenant à l'écran que la note est dans les modèles, ou que la note n'existe plus. Avant, rien ne changeait à l'écran.
- **Autres actions muettes** : déplacer des notes (sélection, ou glisser sur un carnet), donner un statut ou un tag à une sélection, restaurer de la corbeille. Le message nomme le carnet, le statut ou le tag, et le nombre de notes.
- Les messages passent par la file commune (`useNoticesStore`, clés `template` et `notes`) : annoncés aux lecteurs d'écran, effacés après 4 s.
- `useNoteActions` gagne `moveNotes`, `setNotesStatus` et `tagNotes`. Textes : `templates.saved`, `templates.notSaved`, `notes.done.*`.
