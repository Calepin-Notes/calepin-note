# 2026-12-29 : l'anneau de focus entier au bord des colonnes (#353)

Au clavier, l'anneau de focus des entrées de la barre latérale était coupé par le bord de la zone qui défile.

- **Barre latérale** (`AppSidebar.vue`) : la zone qui défile reprend à son compte la marge de la colonne ; l'anneau a la place de se dessiner, rien ne bouge à l'écran.
- **En-têtes de section** (`SidebarSection.vue`) : l'en-tête qui a le focus passe au-dessus de la ligne suivante, qui recouvrait le bas de son anneau.
- Tests : `web/e2e/focus_ring_edges.spec.ts` parcourt les boutons et entrées de la barre latérale et de la liste à 1100 et 834 px et vérifie sur les pixels (`web/e2e/ring_sides.ts`) que les quatre côtés de l'anneau sont dessinés ; sur téléphone, il vérifie que la barre latérale ne gagne aucun défilement.
