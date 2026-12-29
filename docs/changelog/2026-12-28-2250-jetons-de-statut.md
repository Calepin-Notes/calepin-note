# 2026-12-28 : les statuts ont leurs propres couleurs

Première partie de #296 : les rôles manquants, sans renommer les jetons existants.

- Nouveaux jetons de thème `success` et `warning`, à côté de `danger` (`shared/src/brand.ts`), pris dans chaque palette et rapprochés du noir ou du blanc quand il le fallait : 4,5:1 au moins sur cream, white et butter dans les 12 thèmes.
- Teintes `danger-tint`, `success-tint` et `warning-tint` : la couleur à 16 %, calculée pour chaque thème par `themeCssVariables()`. Elles portent du texte `cocoa` seulement.
- L'accent et les pastels ne disent plus un statut :

| Élément | Avant | Après |
|---|---|---|
| Alerte d'erreur (`BaseAlert`), échec de synchro, de diagramme et de mise à jour | rose, corail | `danger` |
| Action destructive d'un menu, avertissement de déconnexion et de suppression de tag | corail | `danger` |
| Conflit (badge, bandeau, bouton, barre latérale) | rose, corail | `warning` |
| Envois en attente ou refusés, stockage non garanti | jaune, corail | `warning` |
| Modèle déjà ajouté, ligne ajoutée d'une comparaison | menthe | `success` |
| Ligne supprimée d'une comparaison | rose | `danger` |

- Une action destructive reste rouge sous le curseur : elle passait en `cocoa`, faute de contraste.
- Catalogue `/design-system` : exemples des trois statuts.

## Tests

- `shared/src/brand.spec.ts` : contrastes, teintes, distinction avec l'accent, teinte rouge, verte ou ambre dans chaque thème.
- `web/src/styles/statuses.spec.ts` : aucun composant ne dit un statut avec un pastel ou l'accent.
- `web/src/pages/dev/DesignSystemPage.spec.ts` : libellés des statuts dans le catalogue.
- `web/e2e/status_colors.spec.ts` : couleurs affichées dans les 12 thèmes.
