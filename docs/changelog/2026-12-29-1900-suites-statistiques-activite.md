# 2026-12-29 19:00 : suites des statistiques d'activité (#127)

- **Passage de minuit** : une page laissée à l'écran gardait la grille et la série de la veille. Elle passe au nouveau jour à minuit, heure de l'appareil, et aussi au retour sur l'onglet ou au réveil de l'ordinateur (`useLocalMidnight`). Le jour choisi dans la grille reste le même quand une nouvelle semaine la décale.
- **Actualisation après une synchronisation** : quand des notes ont été envoyées ou reçues, les tâches cochées sont redemandées au serveur. Une page ouverte dans une autre fenêtre suit donc sans être rouverte. Une demande faite pendant une autre attend sa fin et ne part qu'une fois (`reload()` dans `stores/stats.ts`).
- **Écran tactile** : les carrés de 12 px sont trop petits pour un doigt. Le détail du jour s'affiche en permanence, entre deux boutons de 44 px, « Jour précédent » et « Jour suivant » ; le jour choisi est cerclé dans la grille. On touche près du jour voulu, puis on ajuste. Des carrés de 44 px n'auraient laissé que sept semaines à l'écran. Le jour choisi reste entier à l'écran, sans passer sous la colonne des jours de la semaine.
- **Contraste des niveaux** : mesuré dans les 12 thèmes, aucune couleur à changer. Le contour d'un jour actif tient 3:1 ou plus sur la carte (4,54:1 au minimum), et chaque niveau se distingue du précédent. Un test garde ces valeurs (`activity_levels.spec.ts`).
- **`BaseSection`** : `SettingsSection`, utilisé aussi par l'aide et les statistiques, rejoint les composants de base et le catalogue `/design-system`.

Parcours Playwright ajoutés : cocher une tâche, synchroniser et voir le compte monter avec le vrai serveur ; choisir un jour au doigt.
