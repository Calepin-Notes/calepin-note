---
name: add-field
description: Ajoute un champ à une entité existante de Calepin Notes en touchant toutes les couches dans l'ordre (migration, modèle, factory, contrat partagé, validators, service et règles de sync, transformer, schéma Dexie, UI, i18n fr+en, tests, changelog). Ex. /add-field notes pinned
---

# Ajouter le champ : $ARGUMENTS

Oublier une couche est la cause la plus fréquente de bug sur ce type de tâche. Lis chaque fichier avant de le modifier. Toutes les couches, dans l'ordre :

1. **Migration** — `node ace make:migration add_<field>_to_<table>` : `alterTable`, colonne `nullable()` ou avec `defaultTo` (les lignes existantes !), jamais `notNullable()` sans défaut ; `down()` qui la retire. Valeurs fermées : constante partagée + contrainte `CHECK`. Ne jamais modifier une migration déjà jouée.
2. **Modèle** — `@column() declare <field>: <Type>` (`@column.dateTime()` pour une date, `serializeAs: null` si secret).
3. **Factory** — valeur réaliste ; seeder mis à jour si utile en démo.
4. **Contrat partagé** — interface de l'entité dans `shared/src/entities.ts` (et constantes d'enum le cas échéant).
5. **Validators** — création **et** modification (`optional()` en modification), `vine.enum(...)` pour une enum ; pour une entité synchronisée, validation du `data` des mutations.
6. **Service** — pris en compte à la création et à la modification (modification partielle : champ absent conservé). Entité synchronisée : vérifier les règles de conflit de SPEC §6 (fusion champ par champ des notes : le nouveau champ doit y figurer).
7. **Transformer** — exposer le champ dans **toutes** les variantes concernées (dates en ISO), ou pas du tout s'il est secret.
8. **Base locale** — nouvelle version du schéma Dexie si le champ est indexé ou nécessite une migration de données locales.
9. **UI** — store Pinia, formulaires et affichage ; libellé via `t('<domain>.fields.<field>')` ; aucun texte en dur ; composant < 250 lignes.
10. **i18n** — `web/src/locales/fr/<domain>.json` et `web/src/locales/en/<domain>.json` simultanément (et les clés de chaque valeur d'enum affichée).
11. **Tests** — service et transformer (unit), route ou push/pull (functional : valeur persistée + validation), store/composant (Vitest), parcours Playwright si visible.
12. **Changelog** — `docs/changelog/YYYY-MM-DD-HHMM-add-field-<field>-<resource>.md`.

## Checklist

- [ ] `node ace migration:run` puis `rollback` puis `run` OK
- [ ] Champ dans les validators de création **et** de modification
- [ ] Champ dans **toutes** les variantes du transformer et dans le contrat partagé
- [ ] Règles de fusion/conflit de la sync à jour (si entité synchronisée)
- [ ] i18n fr + en
- [ ] `pnpm typecheck && pnpm lint && pnpm test` OK
- [ ] Changelog créé
