# 2026-12-28 : titre, champs et texte de la note sur le même bord gauche (#307)

- Date, titre, carnet, statut, tags et texte partagent une colonne centrée et un seul bord gauche, dans l'éditeur comme dans l'aperçu. À 1920 px, le titre commençait 221 px à gauche du texte.
- Côte à côte, le titre et les champs s'alignent sur le texte de l'éditeur, au bord gauche de son volet.
- Les listes Carnet et Statut ne dépassent plus 220 px chacune sur grand écran.
- Les numéros de ligne se placent dans la marge, contre le texte, sans le décaler quand la marge suffit.
- La barre de défilement ne décale plus le texte : la marge se calcule sur le volet (`container-type: inline-size`, classe `reading-pane`, variable `--reading-inset` dans `web/src/styles/main.css`).
- Le téléphone ne change pas.
- Test ajouté : `web/e2e/editor_alignment.spec.ts` (1280, 1440, 1920 px et téléphone).
