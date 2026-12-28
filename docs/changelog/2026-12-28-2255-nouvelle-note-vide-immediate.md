# 2026-12-28 : « Nouvelle note » crée tout de suite une note vide (#320)

Dès qu'un compte avait un modèle, « Nouvelle note » ouvrait le sélecteur de modèles et une note vide demandait un clic de plus. Le bouton crée maintenant toujours une note vide, comme son raccourci (Ctrl/Cmd+Alt+N) et l'icône de la barre système.

- Ordinateur et tablette : la flèche à côté du bouton ouvre le menu des modèles et de la galerie, comme avant.
- Téléphone : le bouton flottant crée la note vide ; les modèles restent derrière l'icône en tête de la liste.
- Le sélecteur de modèles (Ctrl/Cmd+T, menu du bouton, note vide) ne propose plus « Note vide » : ce choix n'avait plus d'entrée. `pickerOffersBlank` et l'option `offersBlank` de `openPicker()` disparaissent, ainsi que `newNote()` (`useNoteActions`), remplacé par `createNote()`.
- Texte de la visite guidée adapté, en français et en anglais.
- SPEC §8.6 mise à jour.
