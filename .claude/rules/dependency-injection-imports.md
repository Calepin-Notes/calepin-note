---
description: Injection de dépendances via le conteneur IoC AdonisJS et imports statiques en haut de fichier
paths:
  - "server/app/**/*.ts"
  - "server/providers/**/*.ts"
  - "server/commands/**/*.ts"
---

# Injection de dépendances et imports

## Jamais de `new` sur un service applicatif

Ne **jamais** instancier un service ou une classe injectable avec `new` dans un contrôleur, service, job, commande ou listener. Utiliser le conteneur IoC (https://docs.adonisjs.com/guides/concepts/dependency-injection) :

- Décorer la classe consommatrice avec `@inject()` (`import { inject } from '@adonisjs/core'`) et déclarer les dépendances typées **dans le constructeur**. Les contrôleurs reçoivent ainsi leurs services.
- Résolution à la demande (jobs, commandes) : `app.container.make(Service)` (ou `this.app.container.make(...)` dans une commande), jamais `new Service()`.
- **Abstraction** à plusieurs implémentations (fournisseur d'e-mail, stockage des pièces jointes…) : le jeton est une **classe abstraite** (les interfaces n'existent pas au runtime), liée dans un service provider (`server/providers/*.ts`) : `container.singleton(AbstractClass, (resolver) => resolver.make(Impl))`, puis on injecte la classe abstraite.
- Commande ace : injection de méthode, `@inject()` sur `run()`.
- En test : `app.container.swap(Class, () => fake)` + `app.container.restore(Class)`, ou construire le sujet en lui passant le faux.
- Les services singletons du framework (`db`, `logger`, `hash`, `mail`, `i18n`…) s'utilisent via leurs modules `@adonisjs/*/services/*` : c'est leur API prévue.

## Imports en haut du fichier

- Importer services, modèles, config, transformers **au sommet** du module ; jamais d'`await import(...)` dynamique dans une fonction (on injecte à la place).
- **Seule exception** : un module de job (`server/app/jobs/**`) n'importe pas statiquement un modèle Lucid (ni ce qui en importe un) car la queue charge les jobs au démarrage ; y injecter les services par constructeur (un service n'importe les modèles qu'en `import type`) et importer le modèle via `await import('#models/…')` **dans `execute()`**, avec un commentaire qui explique pourquoi.
