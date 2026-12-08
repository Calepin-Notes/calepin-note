---
description: Tests obligatoires à chaque création ou modification (composants, pages, stores, modèles, services, contrôleurs, transformers, helpers, parcours UI)
---

# Tests obligatoires

À **chaque création ou modification**, écrire ou mettre à jour les tests correspondants **dans la même modification**, puis les exécuter. Une tâche n'est pas terminée tant que les tests ajoutés ou modifiés ne passent pas. Si une fonction ne peut vraiment pas être testée, le signaler explicitement.

## Backend (`server/`, Japa)

- **Contrôleurs** : test functional pour chaque route/action : cas nominal, échec de validation (rien en base), refus d'accès (non connecté → 401), **cloisonnement** (entité d'un autre utilisateur → traitée comme inexistante, 404).
- **Services** : chaque méthode publique testée contre PostgreSQL avec les factories, cas limites et erreurs inclus ; dépendances externes remplacées par `app.container.swap(Class, () => fake)` + `restore`.
- **Transformers** : spec unitaire par transformer (`tests/unit/transformers/<nom>.spec.ts`) : forme exacte de l'objet, valeurs calculées, `null` et relations absentes, et surtout **aucun champ sensible ne fuit** (hash, jetons, `totp_secret`, données d'un autre utilisateur).
- **Modèles, jobs, commandes, middleware, listeners** : testés aussi, pas seulement la « logique métier ».
- Un test d'erreur métier vérifie la classe côté service (`assert.instanceOf(error, NoteNotFoundError)`) et le statut côté HTTP.

## Frontend (`web/`, Vitest + Playwright)

- **Composants, pages, composables, stores Pinia** : Vitest + `@vue/test-utils` : rendu, props, interactions, cas limites (données vides, `undefined`).
- **Toute fonctionnalité visible à l'écran** : au moins un test **Playwright** qui joue le parcours comme un utilisateur (vrais clics, sélecteurs par rôle/libellé puis `data-testid`) et vérifie le résultat à l'écran **et** sa persistance (rechargement complet : la donnée vient de Dexie). Les tests Vitest et functional ne remplacent pas ce test.

## Shared (`shared/`, Vitest)

- Chaque fichier de helpers ou de logique pure a son fichier de test miroir.

## Base de test

- Les tests backend tournent sur **PostgreSQL**, jamais SQLite.
- Suites `unit` / `integration` : isolation par `testUtils.db().withGlobalTransaction()` par groupe.
- Suite `functional` (HTTP) : vider les tables entre les tests (helper `truncateDb()` dans `tests/utils/`) ; **pas de transaction globale** : les handlers HTTP passent par d'autres connexions et ne verraient pas les données.
- Entités socle (utilisateur, carnet, note…) créées par les **factories** de `database/factories/` et des helpers partagés de `tests/utils/` ; jamais de `Model.create` inline ni de helper de fixtures recopié dans une spec.
- Aucun test ne sort sur le réseau (mail, fournisseurs externes : fakes via le conteneur).

## Règles de qualité

- **Arrange / Act / Assert**, un seul comportement par test, noms de tests **en anglais**.
- `test()` plutôt que `it()` côté Vitest.
- Garder l'ensemble vert : `pnpm test` (tous les paquets), `pnpm test:e2e`, `pnpm typecheck`, `pnpm lint`.
