# 2026-12-13

## Test e2e de la carte d'activité indépendant du jour de la semaine (#174)

- `web/e2e/stats.spec.ts` : le parcours clavier de la carte d'activité appuyait sur Flèche haut depuis la case du jour pour atteindre la veille. Le jour où la case du jour est sur la première ligne de sa colonne (dimanche en anglais, lundi en français), la grille ne bouge pas (pas de retour à la ligne, motif grille APG) et le test échouait un jour par semaine.
- Le test coche désormais une tâche le même jour de la semaine précédente et l'atteint avec Flèche gauche, quel que soit le jour d'exécution. Aucun changement de l'application.
