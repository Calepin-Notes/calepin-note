# 2026-12-29 : une seule échelle de texte (#303)

Première partie du complément du design system : les tailles de texte et les niveaux de titres.

- **Texte de 14 px** : un seul nom, `text-sm`. `text-ui` (même taille, même interligne) disparaît, avec les variables `--text-ui` et `--leading-ui`. `--text-sm` et `--text-sm--line-height` viennent de `density` dans `shared/src/brand.ts`.
- **Quatre niveaux de titres**, tous en Nunito 800, déclarés dans `web/src/styles/main.css` (taille, interligne et graisse ensemble) :

| Classe               | Taille | Usage                                                         |
| -------------------- | ------ | ------------------------------------------------------------- |
| `text-title-page`    | 32 px  | pages hors de l'application : compte, note partagée, légal    |
| `text-title-screen`  | 18 px  | écran de l'application : réglages, aide, activité             |
| `text-title-section` | 16 px  | section, fenêtre, titre de liste                              |
| `text-title-group`   | 14 px  | groupe à l'intérieur d'une section                            |

- **Ce qui change à l'écran** : les titres des pages de compte et de bienvenue passent de 20 à 32 px, ceux des pages publiques (24 et 30 px) à 32 px. Les autres titres gardent leur aspect : ils demandaient une graisse 600 que Nunito n'embarque pas, le navigateur affichait déjà la 800.
- **À savoir** : un `styles.css` personnel ou un plugin de l'app de bureau qui utilisait `--text-ui` doit prendre `--text-sm`.
- Section « Texte » dans le catalogue `/design-system` ; brief (§5) et règle `design-system.md` à jour.
- Tests : `type_scale.spec.ts` (Vitest) refuse le retour de `text-ui` et des titres sans niveau ; `type_scale.spec.ts` (Playwright) mesure les niveaux à l'écran.
