# 2026-12-29 13:30 : suppressions qui ont leur propre dialogue (#368)

- **Bouton danger** pour confirmer : la suppression d'un tag, du compte, d'une image (visionneuse), et la déconnexion qui efface les données de l'appareil. Avant, ces boutons ressemblaient à une action ordinaire.
- **Prompt de l'assistant** : le supprimer demande maintenant une confirmation. Avant, un clic suffisait et rien ne le ramenait. Le formulaire qui le modifiait se ferme avec lui.
- **Le texte nomme ce qui disparaît** : le tag, l'image (sa description), l'adresse du compte, le prompt, et ce que contient l'appareil (notes, carnets, tags).
- `TagDialog` : pendant la confirmation, « Enregistrer » disparaît ; le tag est nommé tel qu'il est, pas tel qu'on est en train de le renommer.
