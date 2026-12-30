# 2026-12-30

## Commandes de l'éditeur dans la palette (#32, deuxième partie)

- **Palette (Ctrl/Cmd+K)** : quand une note modifiable est ouverte dans l'éditeur, la palette propose aussi les commandes de l'éditeur (gras, italique, joindre et trier les lignes, changer la casse), avec leurs raccourcis en vigueur. La commande choisie agit sur la sélection, qui est conservée, puis le curseur revient dans le texte.
- Rien n'est proposé sans note ouverte, en aperçu seul ou sur une note en lecture seule (corbeille).
- **Assistant IA** : sa commande n'apparaît que s'il est activé et qu'un passage est sélectionné.

Fichier créé : `web/src/composables/usePaletteEditorCommands.ts`. L'éditeur affiché s'annonce au store `editor` (`commandTarget`).
