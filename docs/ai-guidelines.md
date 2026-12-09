# Consignes pour les assistants IA

Index des règles, agents et skills de `.claude/`, issus de la fusion des instructions de trois projets antérieurs (promotionnal-sourcing, career-transition-ai, boat-management), adaptés à la stack de Calepin Notes. En cas de contradiction, `SPEC.md` fait foi, puis `CLAUDE.md`, puis ces fichiers.

Les chemins sous `web/src/` (`pages/`, `components/base/`, `stores/`, `api/`, `locales/`, `router/`) existent depuis la phase 1 ; `db/` (Dexie) arrive en phase 2 ; `editor/` (extensions CodeMirror) et `markdown/` (rendu de l'aperçu) en phase 3.

## Règles (`.claude/rules/`)

| Fichier | En une ligne |
| --- | --- |
| `bugfix-tests-first.md` | Tout correctif de bug arrive avec un test de non-régression écrit avant ou avec le fix. |
| `tests-required.md` | Tests dans la même modification pour contrôleurs, services, transformers, composants, stores, helpers ; Playwright pour toute fonctionnalité visible ; PostgreSQL en test. |
| `package-manager.md` | pnpm uniquement, commandes ciblées par `--filter`. |
| `no-deprecated-apis.md` | Aucune API dépréciée (ex. `vine.compile` → `vine.create`). |
| `docs-first.md` | Documentation officielle à jour avant tout code lié à un framework. |
| `typescript-conventions.md` | TypeScript strict, pas d'`any`, fonctions courtes (30 lignes, 2 niveaux, 3 paramètres), calcul pur séparé des effets. |
| `prefer-array-methods.md` | `map` / `filter` / `reduce` / `Map.groupBy` plutôt que des boucles à accumulateur ; pas de `forEach`. |
| `shared-helpers-extract-and-test.md` | Toute fonction utilitaire dans un fichier de helpers avec son test miroir. |
| `one-file-per-business-component.md` | Un composant par fichier, une responsabilité métier par fichier. |
| `thin-controllers-domain-errors.md` | Contrôleurs fins, requêtes dans les services, erreurs de domaine dans `app/exceptions/`, types hors de `app/`. |
| `routes-middleware.md` | Routes découpées et nommées par domaine ; accès contrôlé par middleware, jamais dupliqué dans les contrôleurs. |
| `owner-scope.md` | Cloisonnement par utilisateur via une portée centralisée ; entité étrangère = 404 ; `user_id` jamais accepté du client. |
| `dependency-injection-imports.md` | Conteneur IoC et `@inject()`, jamais `new` sur un service ; imports statiques en haut de fichier (exception des jobs). |
| `database-migrations.md` | Migrations réversibles et jamais réécrites, `schema.ts` généré, suppression logique, colonnes secrètes non sérialisées. |
| `enums-factories-seeders.md` | Valeurs finies en constantes partagées, contrainte `CHECK` synchronisée, factory et seeder par modèle. |
| `transformers.md` | Transformers AdonisJS pour toute réponse JSON : préchargement, variantes, aucun secret, tests. |
| `security-and-config.md` | Secrets, `env.get`, journaux sans contenu de notes, hachage, limitation de débit. |
| `vue-components.md` | `<script setup>`, props typées, 250 lignes au maximum, composants génériques extraits. |
| `design-system.md` | Composants `base/`, jetons de marque, Lucide, catalogue `/design-system` tenu à jour. |
| `i18n.md` | fr/en via vue-i18n, aucun texte en dur, parité des clés, dates par un formatteur commun. |
| `local-first-data-access.md` | L'UI lit et écrit Dexie ; réseau par le moteur de sync ou un client API unique ; navigation par Vue Router. |
| `git-workflow.md` | Une issue = une branche = une PR, commits en anglais, `Closes #n`, pas de `--no-verify`, changelog par fichier. |
| `ci-minutes.md` | PR ouverte en draft, passée en ready seulement quand tout est prêt ; pas de CI après le merge. |

## Agents (`.claude/agents/`)

| Agent | Rôle |
| --- | --- |
| `backend` | AdonisJS 7 : contrôleurs, services, modèles, migrations, validators, auth, sync, MCP, transformers. |
| `frontend` | Vue 3 SPA : pages, composants, stores, Dexie, client API, i18n, design system, tests Vitest/Playwright. |
| `tests` | Japa sur PostgreSQL, Vitest, Playwright ; tests obligatoires de sync et de cloisonnement. |
| `reviewer` | Relecture en lecture seule : bloquants, importants, suggestions, score et verdict. |
| `shared` | Paquet `@calepin/shared` : contrats d'entités, protocole de sync, `brand.ts`, helpers purs. |

## Skills (`.claude/skills/`)

| Skill | Usage |
| --- | --- |
| `new-domain` | Nouvelle entité synchronisée ou ressource serveur, de la migration aux tests. |
| `add-field` | Nouveau champ sur une entité existante, à travers toutes les couches (y compris Dexie et règles de sync). |
| `new-vue-page` | Nouvelle page de la SPA : route nommée, page, store, i18n, tests. |
| `new-job` | Job de queue ou tâche planifiée côté serveur (idempotent, testé). |
| `new-event-listener` | Paire event + listener AdonisJS, dispatch depuis un service. |
| `plan-mode` | Recherche → plan → annotations → implémentation, sans code avant validation du plan. |

## Consignes générales

### Communication

- Répondre en français. Code, identifiants, commentaires, noms de tests et messages de commit en anglais ; changelog et documentation en français.
- Si une exigence est ambiguë ou si deux exigences se contredisent, poser la question au lieu de deviner. Ne pas trancher seul une question ouverte.
- Ne créer aucune fonctionnalité hors de `SPEC.md`.

### Workflow

1. **Lire les fichiers existants**, et un voisin du même type, avant de modifier ou de créer.
2. **Plan d'abord** pour toute tâche non triviale (skill `plan-mode`) ; attendre la validation.
3. **Travailler phase par phase** (SPEC §11) : à la fin de chaque phase, tests verts, commit, court résumé avec les points de SPEC §8 couverts et restants, puis attendre l'accord.
4. **Documentation obligatoire** : toute modification notable crée `docs/changelog/YYYY-MM-DD-HHMM-<slug>.md`.
5. Consulter la documentation officielle à jour plutôt que sa mémoire, utiliser la dernière version stable lors d'une installation.

### Tests

- Tests ajoutés ou mis à jour **dans la même modification** que le code ; une tâche n'est pas terminée tant que `pnpm test` (et `pnpm test:e2e` pour l'UI) ne passe pas.
- Bugfix → test de non-régression. Tests de la synchronisation écrits **avant** son implémentation (SPEC §2, §6).
- PostgreSQL en test, jamais SQLite ; factories pour toutes les données ; aucun appel réseau.

### Qualité

- TypeScript strict, aucun `any` non justifié ; aucune API dépréciée ; pnpm uniquement.
- Pas de `console.log` commité : logger AdonisJS.
- Ne jamais modifier `server/start/kernel.ts` sans vérifier les effets de bord.
- Ne jamais modifier ni supprimer une migration déjà jouée ; ne jamais éditer `server/database/schema.ts`.
- Aucune requête Lucid ni logique de formatage dans un contrôleur ; aucune classe d'erreur ni type défini inline.
- Aucun texte d'interface en dur, clés fr et en ajoutées ensemble ; aucune couleur hors jetons de marque ; nom du produit lu depuis `shared/src/brand.ts`.
- Aucune requête sur des données de compte sans la portée propriétaire.

### Commits et PR

- Une issue = une branche = une PR ; commits `type(scope): title (#issue)` en anglais ; `Closes #<issue>` en anglais dans la PR.
- Ne jamais contourner les hooks (`--no-verify`) ; ne jamais committer de secret ni de `.env`.
