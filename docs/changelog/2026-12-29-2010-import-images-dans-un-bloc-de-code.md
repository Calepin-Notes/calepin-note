# 2026-12-29 20:10 : import des images écrites dans un bloc de code (#420)

Une clôture plus courte à l'intérieur d'un bloc (`` ``` `` dans `` ```` ``) était prise pour la fin du bloc : l'image donnée en exemple était remplacée par un marqueur et comptée comme une image de la note.

- **Import** : le texte est coupé avec `fencedLines` (`shared`), comme les tâches et la numérotation des listes. Les fins de ligne Windows restent acceptées.
- Même correction pour l'export des images et pour l'action qui rattache des images déjà importées, qui coupent le texte de la même façon.

Fichier modifié : `web/src/helpers/import_text.ts`.
