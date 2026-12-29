# 2026-12-29 : tests unitaires web instables sur une machine chargée (#406)

- `NotePanel.spec.ts`, `SharedNotePage.spec.ts`, `SettingsPage.spec.ts` : l'éditeur, l'aperçu (avec KaTeX) et les onglets des réglages, chargés à la demande par l'app, sont chargés avant le premier test. Celui-ci payait leur chargement dans son propre délai d'attente.
- `NoteList.spec.ts` : dans le DOM de test, chaque ligne mesurait 0 pixel ; toutes tenaient donc à l'écran, et la liste rendait ses 300 lignes en cascade (0,8 à 1,4 s de calcul). Les lignes ont maintenant la hauteur attendue : les deux tests concernés passent en 0,1 à 0,2 s.
- Aucun délai allongé, aucun test sauté ni affaibli ; l'app n'est pas modifiée.
