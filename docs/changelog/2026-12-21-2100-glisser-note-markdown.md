# 2026-12-21

## Glisser une note avec Option/Alt : son contenu Markdown (#256)

Une note glissée hors de la liste donne toujours un lien `[Titre](calepin://note/<id>)` (terminal, éditeur). Avec **Option/Alt** maintenu, elle donne son contenu Markdown : `# Titre`, une ligne vide puis le corps ; plusieurs notes cochées sont séparées par `---`. On peut ainsi déposer une note d'instructions dans Claude Code ou l'application Claude pour lancer une session, sans serveur MCP.

- La liste ne charge jamais les corps (SPEC §12) : ils sont lus dans Dexie à l'appui du pointeur sur une ligne (`prepareDrag` émis par `NoteListItem`, lu par `NoteList` via `library.readNotes`). S'ils ne sont pas encore lus, ou illisibles, le glisser dépose les liens.
- Helpers `noteMarkdownText` et `noteDragText` dans `web/src/helpers/drag.ts` ; `DraggedNote.body` facultatif.
- SPEC §8.10 mise à jour.
- Tests : `drag.spec.ts`, `NoteListItem.spec.ts`, `NoteList.spec.ts`, Playwright `e2e/note_drag.spec.ts` (avec rechargement).
