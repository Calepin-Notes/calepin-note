# 2026-12-26 : texte perdu en tapant pendant l'ouverture d'une note (#279)

- Pendant qu'une note s'ouvre, l'éditeur montre encore un court instant la précédente. Un titre tapé à ce moment partait vers cette dernière ; si elle venait d'être synchronisée, l'enregistrement était refusé et le texte disparaissait.
- `NotePanel.vue` : le titre et le contenu sont en lecture seule jusqu'à ce que la note demandée soit affichée.
- `useNoteDraft.ts` : quand un enregistrement est refusé alors qu'une autre note est ouverte ou que l'éditeur est fermé, le texte tapé est gardé dans une copie de conflit au lieu d'être abandonné.
- Tests : `useNoteDraft.spec.ts`, `NotePanel.spec.ts` ; le parcours Playwright « selects several notes and moves them to the trash », qui échouait parfois sous charge, couvre le cas à l'écran.
