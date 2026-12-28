# 2026-12-28 : un champ actif ne ressemble plus à un champ invalide

- Nouveau jeton de thème `danger` (`shared/src/brand.ts`), pris dans le rouge de chaque palette et rapproché du noir ou du blanc quand il le fallait. Il ne sert pour l'instant qu'aux champs invalides ; le reste des jetons par rôle relève de #296.
- Champ invalide : bordure, message et icône en `danger`. L'erreur ne repose plus sur la couleur seule (`BaseTextField.vue`, `ShortcutRecorder.vue`).
- Champ actif : sa bordure ne change plus, c'est l'anneau de focus commun qui le montre. Les champs de recherche (notes, palette de commandes, aperçu) portent l'anneau autour du champ entier ; celui de l'aperçu n'en avait aucun.

| Thème | `danger` | Contraste le plus bas (cream, white, butter) |
|---|---|---|
| Calepin clair | #B3204A | 5,77:1 |
| Calepin sombre | #FF8FA3 | 6,96:1 |
| Graphite clair | #B91C1C | 5,88:1 |
| Graphite sombre | #F87171 | 6,48:1 |
| Nord clair | #9F5158 | 4,55:1 |
| Nord sombre | #D9A0A6 | 4,57:1 |
| Solarized clair | #C42D2A | 4,56:1 |
| Solarized sombre | #E87876 | 4,57:1 |
| Catppuccin clair | #C50E36 | 4,55:1 |
| Catppuccin sombre | #F38BA8 | 7,08:1 |
| Gruvbox clair | #9D0006 | 6,86:1 |
| Gruvbox sombre | #FC6857 | 4,54:1 |

## Tests

- `shared/src/brand.spec.ts` (contrastes du jeton), `web/src/styles/fields.spec.ts` (aucun champ ne reprend l'ancienne bordure), `web/e2e/fields.spec.ts` (couleurs affichées dans les 12 thèmes).
