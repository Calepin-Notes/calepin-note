# 2026-12-28 : la carte de thème choisie ne ressemble plus à un champ invalide

- Réglages › Apparence : le thème et le mode choisis ont un cadre `cocoa`, une légende sur fond `selected` et toujours la coche. Le cadre corail se lisait comme une erreur (#328).
- Même règle pour les autres choix encadrés : structures et thèmes de modèles du premier lancement, filtre de la galerie, icône de carnet, version de l'historique, `BaseCard` sélectionnée.

## Tests

- `web/src/styles/selected.spec.ts` : aucun choix n'est encadré dans la couleur d'accent.
- `web/e2e/theme.spec.ts` : cadre, fond et coche affichés dans les 12 thèmes, après un rechargement.
