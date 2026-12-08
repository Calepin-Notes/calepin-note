---
description: Conventions des transformers AdonisJS (@adonisjs/core/transformers) pour toute réponse JSON de l'API
paths:
  - "server/app/transformers/**/*.ts"
  - "server/app/controllers/**/*.ts"
---

# Transformers

## Conventions

- Chaque modèle exposé par l'API a son transformer dans `server/app/transformers/` ; il étend `BaseTransformer<Model>` de `@adonisjs/core/transformers`.
- `toObject()` définit la forme par défaut ; `this.pick()` / `this.omit()` contrôlent précisément les champs exposés.
- Relations : composer les transformers (`author: UserTransformer.transform(this.resource.author)`).
- **Aucune requête en base dans un transformer** : tout est préchargé (`preload`) par le service ; relation optionnelle → `this.whenLoaded()` ou garde explicite.
- La forme JSON des entités synchronisées suit **exactement** les types de `@calepin/shared` (`shared/src/entities.ts`, `shared/src/sync.ts`).

## Variantes

- `toObject()` pour la vue par défaut, méthodes supplémentaires pour d'autres contextes (`forDetailedView()`…), utilisées via `.useVariant('forDetailedView')`.
- Une variante peut être `async` mais reste une transformation de données, sans effet de bord.

## Intégration dans les contrôleurs

- `return serialize(MyTransformer.transform(resource))` ; collections paginées : `MyTransformer.paginate(data, metadata)`.
- Données supplémentaires (préférences, ids…) : arguments supplémentaires de `transform(resource, extraData)`.
- Besoin du `HttpContext` (utilisateur, locale) : `@inject()` sur la variante.

## Types générés

- Écrire les transformers pour que les types générés dans `server/.adonisjs/client/data.d.ts` (exportés par `server/data`) restent simples et stables ; la SPA peut les importer en `import type` pour typer les réponses de l'API.

## Sécurité

- Ne **jamais** exposer `password`, jetons (même hachés), `totp_secret`, `recovery_codes` ni aucun secret : `omit` si besoin.
- Centraliser le formatage (dates ISO, enums) dans le transformer ; préférer des champs explicites (`isActive`) à une déduction côté client.
- Le `user_id` n'est jamais accepté depuis le client (SPEC §5) ; l'exposer ou non est un choix explicite du transformer.

## Tests

Chaque transformer créé ou modifié a sa spec (`tests/unit/transformers/<nom>.spec.ts`) : forme exacte, `null`, relations absentes, aucune fuite de champ sensible. Une conversion pure appelée par le transformer va dans un helper testé.

## Ce que j'attends quand tu génères un transformer

- Fichier complet si la modification est importante, avec les extraits de contrôleur/route pour l'intégrer.
- Code qui compile en TypeScript strict et suit la doc AdonisJS 7 des transformers.
- En cas d'hésitation sur la structure : une forme de base `toObject()` + une ou deux variantes pertinentes.
