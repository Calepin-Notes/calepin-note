# 2026-12-28 : une couleur par type d'alerte Markdown

Issue #321. Note et Important avaient la même couleur, Attention suivait l'accent (bleu en Nord et en Solarized).

- Cinq types, cinq couleurs, la même teinte dans les 12 thèmes (`alertTokens` dans `shared/src/brand.ts`) :

| Type | Jeton | Teinte |
|---|---|---|
| Note | `info` | bleu |
| Astuce (`TIP`) | `success` | vert |
| Important | `important` | violet |
| Avertissement (`WARNING`) | `warning` | ambre |
| Attention (`CAUTION`) | `danger` | rouge |

- Deux nouveaux jetons de thème, `info` et `important`, pris dans chaque palette et réservés à ces alertes. Calepin n'avait pas de bleu : il en gagne un, qui ne sert à rien d'autre.
- Barre latérale dans la couleur pleine, à 3:1 au moins dans l'aperçu comme dans l'éditeur ; fond à 16 %, comme les teintes de statut.
- Export HTML : les alertes prennent elles aussi la couleur de leur type (toutes étaient en lavande).
- Catalogue `/design-system` : les cinq alertes.

## Tests

- `shared/src/brand.spec.ts` : barre à 3:1, texte à 4,5:1, écart visible entre les cinq couleurs, teintes bleue et violette, par thème.
- `web/src/styles/alerts.spec.ts`, `web/src/helpers/html_document.spec.ts`.
- `web/e2e/alert_colors.spec.ts` : couleurs affichées dans l'éditeur et l'aperçu, dans les 12 thèmes.
