# 2026-12-17

## Glisser un carnet vers une autre application (phase 14, issue #206)

- Glisser un carnet de la barre latérale vers un terminal ou un éditeur dépose son nom et son identifiant en `text/plain` : `Projets (carnet <id>)`, le mot « carnet » suivant la langue de l'interface (`notebook` en anglais, clé `notes.notebook.dragLabel`). Pas de lien `calepin://notebook/` : l'application n'ouvre que les liens de notes (SPEC §8.10).
- Dans l'application, le même glisser réordonne ou imbrique toujours les carnets (`effectAllowed` passe de `move` à `copyMove`, comme pour les notes).
- Fonctionne aussi dans la version web (simple texte).
- Modifiés : `web/src/helpers/drag.ts` (`notebookDragText`), `web/src/composables/useNotebookDrop.ts`, `web/src/locales/{fr,en}/notes.json`, tests `web/src/helpers/drag.spec.ts`, `web/src/composables/useNotebookDrop.spec.ts`, `web/e2e/note_drag.spec.ts`.
