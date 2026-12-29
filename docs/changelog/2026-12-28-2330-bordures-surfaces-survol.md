# 2026-12-28 : champs, colonnes, survol et sélection visibles dans les 12 thèmes

Corrige #298 et #315 : c'est le même changement de surfaces.

- **Champs et contrôles** : nouvelle bordure `control` (`cocoa-soft` à 75 %, celle des boutons secondaires), 3:1 au moins sur toutes les surfaces. Elle était entre 1,11 et 1,98:1. `outline` reste aux filets et aux cartes.
- **Trois colonnes** : la barre latérale, la liste et l'éditeur ont un écart d'au moins 1,05:1 (la liste et l'éditeur se confondaient, 1,00:1, en Nord et Solarized). Nouveau jeton `panel` pour la liste de notes.
- **Ordre des surfaces** : le même dans tous les thèmes ; `white` est toujours plus clair que la page. Les palettes Graphite, Nord, Solarized, Catppuccin et Gruvbox changent en conséquence, avec leurs propres couleurs ou un mélange de deux d'entre elles. En Calepin clair, aucune couleur de la marque ne change.
- **Survol** : une seule couleur `hover`, au moins 1,07:1 avec la surface (1,04:1 avant dans neuf thèmes). La ligne sélectionnée s'en distingue ; le mode d'édition actif et le choix actif d'un groupe passent sur `selected`.
- **Sélection dans l'éditeur** : fond `selected`, au moins 1,25:1 (1,11 à 1,20:1 avant dans quatre thèmes clairs).
- **Voile des fenêtres** : `veil`, 40 % en clair et 70 % en sombre (30 % partout avant).
- `overlayColors()` (`shared/src/brand.ts`) définit `control`, `hover` et `veil`, posées sur les surfaces ; `themeCssVariables()` les écrit pour chaque thème.

## Tests

- `shared/src/brand.spec.ts` : écarts, ordre des surfaces, bordures, survol, sélection et voile dans chaque thème.
- `web/src/styles/surfaces.spec.ts` : les composants utilisent ces jetons.
- `web/e2e/surfaces.spec.ts` : colonnes, champs, survol, ligne et texte sélectionnés, voile, mesurés à l'écran dans les 12 thèmes.
