# 31/12/2026 : lint et formatage de `shared/` (issue #13)

Le paquet partagé n'avait ni ESLint ni Prettier : son script `lint` ne faisait que revérifier les types. Il suit maintenant les règles du serveur, sans changement de comportement.

- **Configuration** : `shared/eslint.config.js` (nouveau) reprend le préréglage d'AdonisJS dans sa variante pour bibliothèque (`configPkg()`, mêmes règles que `configApp()` côté serveur) ; Prettier utilise `@adonisjs/prettier-config`, comme `server/`. Aucune nouvelle version de paquet : les quatre outils étaient déjà installés pour le serveur.
- **Scripts** : `lint` lance ESLint et `format` (nouveau) lance Prettier sur `src`. `pnpm lint` et `pnpm format` à la racine couvrent donc `shared/`, et la CI aussi. La vérification des types reste dans `typecheck`.
- **Formatage** : tout `shared/src` est passé une fois dans Prettier.
- **Corrections à la main** : `Number.parseInt` au lieu de `parseInt`, trois variables renommées qui en masquaient une autre, le caractère BOM écrit `\uFEFF` dans deux expressions régulières au lieu d'être invisible, et deux exceptions motivées pour les expressions qui visent les caractères de contrôle.
- **Test de publication** : `scripts/release.test.mjs` lit `brand.ts` quel que soit le type de guillemets.
