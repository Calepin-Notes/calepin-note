# 2026-12-10

## « Nouvelle note » ouvre le sélecteur de modèles (#94)

- **Comportement** (SPEC §8.6) : quand le compte a au moins un modèle, le bouton « Nouvelle note » de la liste ouvre le sélecteur de modèles. « Note vide » y est le premier choix, déjà sélectionné : Entrée crée la note vide tout de suite. Un modèle choisi crée la note à partir de ce modèle.
- **Sans aucun modèle**, le bouton crée une note vide directement, comme avant.
- **Inchangé** : le raccourci et la commande « Nouvelle note » créent toujours une note vide sans passer par le sélecteur ; Ctrl/Cmd+T et le bouton « Utiliser un modèle » d'une note vide ouvrent le sélecteur sans le choix « Note vide ».
- **Détails** :
  - `useTemplatesStore().openPicker(noteId, { offersBlank })` et l'état `pickerOffersBlank` ;
  - `useNoteActions().newNote()` décide entre création directe et sélecteur ;
  - dans `TemplatePicker.vue`, le choix « Note vide » affiche un court texte à la place de l'aperçu et le bouton devient « Créer une note vide ». La recherche le masque s'il ne correspond pas.
- **Tests** : specs Vitest du store, du composable, du sélecteur et de la liste ; parcours Playwright « Nouvelle note propose les modèles, le modèle choisi crée la note, conservée après rechargement », et le parcours existant passe maintenant par « Note vide ».
