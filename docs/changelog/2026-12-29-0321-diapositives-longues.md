# 2026-12-29 : une diapositive plus haute que l'écran montre qu'elle continue (#335)

- La diapositive garde sa taille de texte. Ses bords s'estompent là où il reste du contenu, et un bouton « La suite » descend d'un écran.
- Au clavier : ↓ et ↑ défilent de quelques lignes, Espace, Page suivante et Page précédente d'un écran. Une fois au bord, la touche change de diapositive. Une touche maintenue s'arrête au bord.
- ← et → changent toujours de diapositive, tout comme Entrée, Retour arrière, Début et Fin. Une diapositive qui tient à l'écran se comporte comme avant.
- Chaque diapositive s'ouvre en haut.
- Boutons du pied (précédente, suivante, quitter) : 44 × 44 px au lieu de 28.
- Code : `useSlideScroll.ts`, `slideScrollStep()` (`helpers/presentation.ts`), `PresentationPage.vue`. Tests : `web/e2e/presentation.spec.ts`.
