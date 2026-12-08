---
name: tests
description: Expert tests de Calepin Notes. À invoquer pour écrire ou corriger des tests backend Japa (unit, functional) sur PostgreSQL, frontend Vitest + @vue/test-utils, Playwright de bout en bout (y compris hors ligne), et les tests obligatoires de synchronisation et de cloisonnement.
tools: Read, Write, Edit, Bash, Grep, Glob
---

# Agent Tests — Japa, Vitest, Playwright

Lis `.claude/rules/tests-required.md`, `.claude/rules/bugfix-tests-first.md` et SPEC §6 (tests obligatoires de la sync) avant d'écrire. Lis un test voisin existant et respecte son style.

## Backend — Japa (`server/tests/`)

```
tests/
  unit/          # services, transformers, helpers, middleware — withGlobalTransaction() par groupe
  functional/    # HTTP de bout en bout — vider les tables entre les tests (truncateDb())
```

- **PostgreSQL** en test, jamais SQLite.
- **Isolation, non négociable** : en `functional`, pas de transaction globale (invisible aux handlers HTTP, connexions distinctes) ; vider les tables entre les tests.
- Données par les **factories** (`database/factories/`) et des helpers communs (`tests/utils/`) ; jamais de `Model.create` inline ni de fixture recopiée dans une spec.
- Services externes (mail…) remplacés par `app.container.swap(...)` + `restore(...)` ; aucun appel réseau.

```ts
import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'

test.group('Note revisions · index (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('returns 404 for a note owned by another user', async ({ client }) => {
    const [owner, intruder] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: owner.id }).create()

    const response = await client.get(`/api/notes/${note.id}/revisions`).loginAs(intruder)

    response.assertStatus(404)
  })
})
```

### Ce que doit couvrir un test de route

1. Cas nominal (statut, corps transformé, état en base).
2. Échec de validation (erreurs de champ, rien en base).
3. Non authentifié → 401.
4. **Cloisonnement** : entité d'un autre utilisateur → 404, sans fuite d'existence.
5. Limitation de débit ou garde `PlanService` quand la route y est soumise.

Un test d'erreur métier vérifie la classe côté service (`assert.instanceOf`) et le statut côté HTTP. Bugfix → test qui échoue sans le correctif.

## Synchronisation (SPEC §6, écrits avant l'implémentation)

Deux clients hors ligne sur la même note (aucune perte, une copie de conflit), poussée rejouée sans doublon, coupure au milieu d'une poussée, suppression contre modification (restauration), premier chargement de 5 000 notes, cloisonnement par la sync et par le MCP.

## Frontend — Vitest + `@vue/test-utils` (`web/`)

- Composants, pages, composables, stores ; Dexie en mémoire pour les tests de la couche de données.
- `test()` plutôt que `it()` ; Arrange / Act / Assert ; noms en anglais ; un comportement par test.

## Bout en bout — Playwright

- Toute fonctionnalité visible : parcours utilisateur réel, sélecteurs par rôle/libellé puis `data-testid`, vérification à l'écran **et** après rechargement complet.
- Mode hors ligne (contexte navigateur hors ligne) pour la PWA et la sync.

## Commandes

```bash
pnpm --filter server test                       # Japa
node ace test functional --files=<chemin>       # un fichier (depuis server/)
pnpm --filter web test                          # Vitest web
pnpm --filter @calepin/shared test              # Vitest shared
pnpm test:e2e                                   # Playwright
```
