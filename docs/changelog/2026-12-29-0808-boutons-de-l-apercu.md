# 2026-12-29 : le bouton de recherche de l'aperçu ne couvre plus le bouton « copier » (#383)

Quand une note commençait par un bloc de code, le bouton de recherche de l'aperçu, posé dans le coin en haut à droite, recouvrait le bouton « copier » du bloc. Même chose avec les boutons d'un diagramme, et avec tout bloc amené en haut par le défilement.

- Les boutons des blocs (copier, commandes d'un diagramme) laissent libre la colonne du bouton de recherche : 2 rem à la souris, 3 rem au doigt (`--preview-corner`, classe `preview-scroller` dans `web/src/styles/main.css`).
- Seulement ce qui manque : quand la marge à côté du texte suffit (`--reading-margin`), rien ne bouge. Le texte et les blocs gardent toute leur largeur.
- La page publique d'une note partagée, les exports et le mode présentation n'ont pas ce bouton : ils ne changent pas. Un diagramme en plein écran non plus.
- Le nom du langage ne se coupe plus dans un panneau très étroit.
- Test : `web/e2e/preview_buttons.spec.ts` (fenêtre étroite, côte à côte, pleine largeur, téléphone, bloc amené en haut par le défilement).
