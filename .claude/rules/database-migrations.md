---
description: Migrations réversibles et jamais réécrites, schéma généré en lecture seule, conventions de tables et colonnes sensibles
paths:
  - "server/database/**/*.ts"
  - "server/app/models/**/*.ts"
---

# Base de données et migrations

- Migrations générées par `node ace make:migration <name>`, **toujours** avec un `down()` réversible (retirer contraintes puis colonnes/tables).
- **Ne jamais modifier** une migration déjà exécutée (en production ou partagée), ni supprimer une migration existante : écrire une nouvelle migration.
- Ajout de colonne sur une table existante : `nullable()` ou `defaultTo(...)`, jamais `notNullable()` sans défaut.
- Tables en snake_case pluriel ; index sur les clés étrangères et les colonnes filtrées (`user_id`, `sync_seq`, `deleted_at`…).
- Colonnes communes et identifiants des entités synchronisées : SPEC §5 (UUID v7 générés côté client, `user_id`, `revision`, `sync_seq`, `created_at`, `updated_at`, `deleted_at`). Suppression **logique** (`deleted_at`), jamais de suppression physique immédiate.
- `server/database/schema.ts` est **généré** : le lire pour connaître le schéma, ne jamais l'éditer à la main.
- Jamais de `SELECT *` en production : colonnes explicites.
- Toute colonne dont le nom contient `password`, `token`, `secret`, `hash`, `key` ou `recovery` porte `serializeAs: null` dans le modèle.
- Vérifier une migration par `node ace migration:run && node ace migration:rollback && node ace migration:run`.
