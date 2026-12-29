# 2026-12-29 : des textes hiérarchisés sur l'écran des notes (#311)

Sur l'écran des notes, titres, entrées et compteurs se ressemblaient. Chaque rôle a maintenant son style, pris dans l'échelle de texte de #303 (aucun nouveau niveau, aucune couleur changée).

| Texte                              | Avant                 | Maintenant                             |
| ---------------------------------- | --------------------- | -------------------------------------- |
| Titre de la note ouverte           | 24 px, Nunito 700     | 24 px, Nunito 800 (même rendu)         |
| Titre de la liste                  | 16 px, Nunito 800     | inchangé                               |
| Titres des lignes                  | 14 px, Inter 600      | 14 px, Inter 500 ; note ouverte 600    |
| En-têtes de la barre latérale      | 12 px, Nunito 800     | 14 px, Nunito 800 (`text-title-group`) |
| Entrées de la barre latérale       | 14 px, Inter 400      | inchangées ; entrée ouverte 600        |
| Compteurs de la barre latérale     | 12 px, Inter          | 12 px, JetBrains Mono 400              |

- La note ouverte demandait une graisse 800 qu'Inter n'embarque pas : elle s'affichait comme les autres lignes. Elle s'en distingue maintenant par la graisse, pas seulement par le fond.
- Tests : `type_scale.spec.ts` (Playwright) mesure ces niveaux à 1280 et 834 px.
