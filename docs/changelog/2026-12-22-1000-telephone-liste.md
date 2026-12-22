# 2026-12-22

## Téléphone : liste de notes plus dense et mode sélection (#57)

- Barre de la liste sur deux lignes : retour, titre, modèles et sélection, puis recherche et tri (en icône).
- Lignes : le titre, puis la date et l'extrait sur la même ligne. Statut, tags et chemin du carnet suivent seulement s'il y en a. Le chemin n'est plus un bouton sur téléphone : toute la ligne ouvre la note.
- Mode sélection : « Sélectionner des notes » affiche les cases, un appui coche la note, « Terminé » décoche tout et quitte le mode (`navigation.selecting`). Changer de vue le quitte aussi.
- Actions groupées sous la liste, sur deux colonnes.
- Fichier créé : `NoteBadges.vue`. Hauteur estimée des lignes propre au téléphone (`phoneNoteRowEstimate`).
- Tests : Vitest et Playwright `e2e/mobile.spec.ts`.
