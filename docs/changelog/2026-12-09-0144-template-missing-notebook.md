# 2026-12-09

## Modèles : création automatique du carnet manquant

Quand un modèle indique un carnet (`notebook:` dans son en-tête) qui n'existe pas, l'application le crée au lieu de ranger la note dans le carnet affiché.

- Les parents manquants d'un chemin sont créés aussi : `notebook: [Travail, Clients, Acme]` réutilise `Travail` s'il existe et crée seulement `Clients` puis `Acme`.
- Dans un espace de travail, le chemin manquant est créé sous la racine de l'espace (le nom de la racine en tête du chemin est facultatif), pour que la note reste visible.
- Un carnet existant hors de l'espace de travail actif n'est pas dupliqué : la note va dans le carnet affiché, comme avant.
- Vaut pour une nouvelle note et pour une note vide remplie depuis le sélecteur de modèles. Les carnets et la note sont écrits dans la même transaction, donc synchronisés ensemble.
- Aide de syntaxe des modèles mise à jour (fr et en).

Fichiers : `web/src/helpers/template_notebook.ts` (+ test), `web/src/stores/templates.ts`, `web/src/helpers/note_placement.ts` (suppression de `notebookInScope`, devenu inutile), `web/e2e/templates.spec.ts`.
