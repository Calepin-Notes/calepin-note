# 2026-12-29 : blocs de code aux couleurs de chaque thème (#129)

Les blocs de code gardaient les couleurs `github-light` et `github-dark` dans les 12 thèmes, et aucun thème n'atteignait 4,5:1 (2,59 pour les commentaires en Nord sombre). Chaque thème a maintenant ses propres couleurs.

- **Palettes** : `codePalettes` dans `shared/src/brand.ts`, sept rôles (`codeTokens` : mot-clé, chaîne, constante, fonction, type, propriété, commentaire), pris dans la palette de chaque thème, sous les licences déjà notées (`themeCredits`). Variables CSS `--color-code-<rôle>`. Lignes retirées et ajoutées d'un `diff` : `danger` et `success`.
- **Contraste** : 4,5:1 au moins pour chaque couleur, testé dans les 12 thèmes. Le bloc a désormais son propre fond, `surface`, y compris dans une alerte ou une citation.
- **Rendu** : un seul thème Shiki, `web/src/markdown/code_theme.ts`, traduit les grammaires en rôles, écrits en classes (`syntax-keyword`…) au lieu de deux couleurs par mot. Changer de thème ne recalcule rien.

| Mesure                                    | Avant               | Après               |
| ----------------------------------------- | ------------------- | ------------------- |
| HTML d'un bloc TypeScript de 3,9 ko       | 39,9 ko             | 18,4 ko             |
| HTML d'un bloc CSS de 8 ko                | 89,1 ko             | 36,6 ko             |
| Précache du service worker                | 722 fichiers, 19 534 Kio | 656 fichiers, 18 016 Kio |

- Le précache baisse parce que les thèmes livrés avec Shiki ne sont plus embarqués (`shiki/core` et `shiki/langs`). Les langages sont les mêmes.
- **Toujours en clair** : les exports HTML (classes et règles dans la feuille du fichier) et les blocs de code de la page publique d'une note partagée, sur fond clair même quand le système du visiteur est en sombre. Les e-mails n'ont pas de code coloré.
- Catalogue `/design-system` : les couleurs du code, rôle par rôle. Brief de marque et SPEC §7 à jour.
- Tests : `brand.spec.ts`, `code_theme.spec.ts`, `code_html.spec.ts`, `preview_dom.spec.ts`, `web/e2e/code_colors.spec.ts` (12 thèmes, bloc dans une alerte compris), page partagée en sombre dans `share.spec.ts`. `accent_text.spec.ts` n'exclut plus les blocs de code.
