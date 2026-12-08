---
description: Valeurs finies en constantes typées partagées, contrainte CHECK synchronisée, factory et seeder pour tout nouveau modèle
paths:
  - "server/app/models/**/*.ts"
  - "server/database/**/*.ts"
  - "server/app/jobs/**/*.ts"
  - "shared/src/**/*.ts"
---

# Enums, modèles, factories et seeders

S'applique **chaque fois** que tu ajoutes ou modifies une colonne à valeurs finies (statut, type, rôle, portée…), un modèle, ou une table de suivi de job.

## 1. Valeurs finies → constante `as const` + type dérivé

- Une seule source de vérité, dans `@calepin/shared` quand le client ou le protocole de sync l'utilise (cas de toutes les entités synchronisées), sinon à côté du modèle.
- Suivre la forme déjà en place dans `shared/src/entities.ts` :

```ts
export const noteStatuses = ['none', 'active', 'on_hold', 'completed', 'dropped'] as const
export type NoteStatus = (typeof noteStatuses)[number]
```

  (forme objet équivalente admise : `export const X_STATUSES = { PENDING: 'pending' } as const` + `type XStatus = (typeof X_STATUSES)[keyof typeof X_STATUSES]`).
- Jamais de chaîne magique dans le code métier, les validators (`vine.enum(noteStatuses)`), les migrations ou les tests : **réutiliser la constante**.

## 2. Contrainte SQL `CHECK` générée depuis la constante

```ts
this.schema.raw(`
  ALTER TABLE "${this.tableName}"
  ADD CONSTRAINT "${this.tableName}_status_check"
  CHECK (status IN (${noteStatuses.map((s) => `'${s}'`).join(',')}))
`)
```

Objectif : TypeScript, modèle, validator, Dexie et base **parfaitement synchronisés**. Le `down()` retire la contrainte.

## 3. Modèles lisibles

Un modèle utilisé par le métier déclare ses `@column`, relations (`@belongsTo`, `@hasMany`…) et types d'enum ; hériter du schéma généré (`database/schema.ts`) ne suffit pas seul dès qu'il y a de la logique ou des enums.

## 4. Factory pour chaque modèle

- Chaque modèle a sa factory dans `server/database/factories/<modele>_factory.ts`, valeurs réalistes (faker), enums tirés des constantes (`faker.helpers.arrayElement(noteStatuses)`), propriétaire (`user_id`) surchargeable.
- Les tests utilisent ces factories, jamais d'objet monté à la main.

## 5. Seeder pour ce qui est visible dans l'UI

- Tout modèle exposé dans l'interface a au moins un seeder de démo (`server/database/seeders/`) : plusieurs enregistrements dans différents statuts, **au moins deux utilisateurs** pour vérifier le cloisonnement.
- Documenter comment lancer le seeder (`node ace db:seed`) dans le seeder ou la doc.

## 6. Jobs et tables de suivi

Pour un job dont l'état est stocké ou visible : constantes de statut + contrainte `CHECK` + factory + seeder si visible dans l'UI. L'intégration n'est pas terminée tant que ces quatre éléments ne sont pas en place.
