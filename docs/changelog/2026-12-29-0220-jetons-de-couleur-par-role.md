# 2026-12-29 : jetons de couleur nommés par rôle (#296)

Les jetons de couleur portaient un nom de couleur (`coral`, `cocoa`…) alors que leur teinte change avec chacun des 12 thèmes. Ils portent maintenant le nom de leur rôle. Tout est renommé d'un coup, sans alias. **Aucune couleur ne change.**

| Avant        | Après           | Rôle                             |
| ------------ | --------------- | -------------------------------- |
| `cream`      | `page`          | fond de page                     |
| `white`      | `surface`       | éditeur, cartes, champs, menus   |
| `butter`     | `surface-muted` | barre latérale, fonds discrets   |
| `cocoa`      | `ink`           | texte principal                  |
| `cocoa-soft` | `ink-soft`      | texte secondaire                 |
| `outline`    | `line`          | filets, bords de carte           |
| `coral`      | `accent`        | accent décoratif                 |
| `coral-deep` | `accent-strong` | accent des textes et des boutons |

- Les classes Tailwind (`bg-page`, `text-ink`, `border-line`…) et les variables CSS (`--color-page`, `--color-ink`…) suivent, dans l'app, le site, les e-mails et l'export HTML.
- Inchangés : `panel`, `selected`, `scrim`, `control`, `hover`, `veil`, les statuts, `info`, `important` et les pastels (`sun`, `mint`, `lavender`, `rose`), réservés au classement.
- **À savoir** : un `styles.css` personnel ou un plugin de l'app de bureau qui utilisait une variable renommée (`--color-cocoa`, par exemple) doit prendre le nouveau nom.
- Tests : `token_names.spec.ts` (app et site) refuse le retour des anciens noms, que Tailwind ignorerait sans erreur.
- `SPEC.md` §8 bis, brief de marque et règle `design-system.md` à jour.
