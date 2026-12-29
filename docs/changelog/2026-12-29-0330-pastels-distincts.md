# 2026-12-29 : pastels de classement distincts dans chaque thème (#300)

Les quatre pastels qui classent carnets, tags et statuts de note (`mint`, `lavender`, `rose`, `sun`) se confondaient dans plusieurs thèmes. Ils gardent leur nom, stocké avec les tags : aucune donnée ne change.

- **Règle** : distance perceptuelle OKLab de 0,085 au moins entre deux pastels d'un thème (la paire la plus proche de Calepin est à 0,087), et chaque pastel reste dans les teintes de son nom. Les deux sont testées dans `brand.spec.ts` pour les 12 thèmes.
- **Palettes reprises** :

| Thème             | Paire la plus proche avant | Après |
| ----------------- | -------------------------- | ----- |
| Nord sombre       | 0,026                      | 0,092 |
| Catppuccin sombre | 0,029                      | 0,092 |
| Gruvbox clair     | 0,051                      | 0,092 |
| Gruvbox sombre    | 0,064                      | 0,092 |
| Graphite clair    | 0,069                      | 0,103 |
| Solarized clair   | 0,071                      | 0,087 |
| Solarized sombre  | 0,077                      | 0,093 |

- Nord clair passait la distance, mais sa lavande était un rose et son rose un orange : les deux sont ramenés vers la teinte de leur nom.
- Calepin, Graphite sombre et Catppuccin clair ne changent pas.
- Le texte posé sur les pastels, le surlignage et les teintes de syntaxe de l'éditeur gardent 4,5:1.
- Tests : `brand.spec.ts`, `web/e2e/pastels.spec.ts` (badges de statut dans les 12 thèmes). `seedNotes()` accepte un statut.
- Brief de marque à jour.
