# 2026-12-28 : « Nouvelle note » en bouton plein, en-tête d'éditeur allégé (#313)

- Ordinateur et tablette : « Nouvelle note » était une icône de 28 px, au même poids que « Masquer la barre latérale ». C'est maintenant un bouton plein avec son libellé, collé à la flèche des modèles (bouton divisé). Il occupe la ligne du haut de la liste, avec le bouton de la barre latérale ; la ligne passe sur deux lignes si la liste est trop étroite.
- Le téléphone garde son bouton flottant et l'icône des modèles.
- En-tête de l'éditeur : les trois modes d'affichage sont réunis dans un même cadre. Les options d'affichage (numéros de ligne, largeur de lecture…) passent dans le menu « ⋯ », comme sur téléphone, et s'ouvrent dans une fenêtre. Le mode sans distraction garde son bouton (SPEC §8.1).
- Infobulles inchangées : elles relèvent de #326.
- `BaseMenu` : variante `split`, la fin d'un bouton divisé, montrée dans le catalogue du design system. `usePhoneEditorActions` devient `useEditorMenuActions` ; `EditorOptions.vue` est supprimé.
- Aucune couleur ni jeton de thème ajouté.
- Tests : `web/e2e/new_note_button.spec.ts`.
