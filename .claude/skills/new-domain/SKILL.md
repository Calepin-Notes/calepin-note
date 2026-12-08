---
name: new-domain
description: Crée un domaine métier complet de Calepin Notes (contrat partagé, migration, modèle, factory, seeder, erreurs, validators, service avec portée propriétaire, transformer, sync ou routes API, schéma Dexie, store, pages, i18n, tests, changelog). À utiliser quand on ajoute une nouvelle entité ou ressource prévue par SPEC.md. Ex. /new-domain templates
---

# Nouveau domaine : $ARGUMENTS

`<Domain>` = PascalCase, `<domain>` = snake_case. Vérifie d'abord que le domaine est prévu par SPEC §5 / §9 (aucune fonctionnalité hors SPEC). Lis un domaine existant de référence (modèle, service, contrôleur, tests) et `shared/src/entities.ts` avant d'écrire.

Deux cas :
- **Entité synchronisée** (notebooks, notes, tags, note_tags, templates…) : écrite par la SPA dans Dexie puis poussée par la sync ; **pas de CRUD REST**.
- **Ressource serveur** (jetons, révisions, partages…) : routes API dédiées (SPEC §9).

## Fichiers, dans l'ordre

1. **Contrat partagé** — `shared/src/entities.ts` (ou fichier du domaine) : interface étendant `SyncedEntityBase` si synchronisée ; constantes d'enum `as const` + type dérivé ; ajout à `syncEntities` dans `shared/src/sync.ts` si synchronisée.
2. **Erreurs** — `server/app/exceptions/<domain>_errors.ts` : `<Domain>NotFoundError` (404)… étendant `DomainException`, codes `E_*` ajoutés à `ignoreCodes`.
3. **Migration** — `node ace make:migration create_<domain>s_table` : `id` uuid (v7, fourni par le client), `user_id` → `users` `onDelete('CASCADE')` indexé, `revision`, `sync_seq`, `created_at`, `updated_at`, `deleted_at` pour une entité synchronisée ; index sur les FK ; contrainte `CHECK` générée depuis les constantes ; `down()` qui retire contraintes puis table.
4. **Modèle** — `server/app/models/<domain>.ts` : colonnes typées avec l'enum, relations, `serializeAs: null` sur toute colonne secrète, portée propriétaire branchée.
5. **Factory** — `server/database/factories/<domain>_factory.ts` (propriétaire surchargeable, enums via `faker.helpers.arrayElement`).
6. **Seeder** — `server/database/seeders/<domain>_seeder.ts` si visible dans l'UI (deux utilisateurs au moins).
7. **Validators** — `server/app/validators/<domain>.ts` : `vine.create({...})` (jamais `vine.compile`), `vine.enum(...)`, jamais de `user_id`. Pour une entité synchronisée : validation du `data` des mutations.
8. **Service** — `server/app/services/<domain>_service.ts` : `@inject()`, lectures/écritures par la portée propriétaire (étranger → 404), transactions, JSDoc. Entité synchronisée : branchement dans le traitement push (révision, `sync_seq`, conflits selon SPEC §6) et dans le pull.
9. **Transformer** — `server/app/transformers/<domain>_transformer.ts` (`BaseTransformer`, forme identique au contrat partagé, aucun secret).
10. **Contrôleur + routes** (ressource serveur uniquement) — `server/app/controllers/<domain>s_controller.ts` fin et injecté ; `server/start/routes/<domain>.ts`, routes nommées `ressource.action`, sous `auth()` et la limitation de débit adaptée.
11. **Base locale** — nouvelle version du schéma Dexie (`web/src/db/`) avec la table et ses index ; écritures avec entrée d'outbox dans la même transaction.
12. **Store Pinia** — `web/src/stores/<domain>.ts` : lit/écrit Dexie, jamais le réseau.
13. **Pages / composants** — voir la skill `new-vue-page`.
14. **i18n** — `web/src/locales/{fr,en}/<domain>.json` en même temps (et `server/resources/lang/` si le serveur produit du texte).
15. **Tests** —
    - `server/tests/unit/services/<domain>_service.spec.ts`, `tests/unit/transformers/<domain>_transformer.spec.ts` ;
    - `server/tests/functional/…` : nominal, validation, 401, cloisonnement 404 (et push/pull pour une entité synchronisée, mutation rejouée, conflit) ;
    - `web/` : store et composants (Vitest), parcours Playwright avec persistance ;
    - `shared/` : helpers ajoutés.
16. **Changelog** — `docs/changelog/YYYY-MM-DD-HHMM-<slug>.md` (date en titre, fichiers créés, comportements).

## Vérification

```bash
cd server && node ace migration:run && node ace migration:rollback && node ace migration:run
pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e
```
