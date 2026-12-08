---
description: Un composant par fichier, une responsabilité métier par fichier
paths:
  - "web/src/**/*.vue"
  - "server/app/**/*.ts"
---

# Une responsabilité par fichier

## Frontend

- **Un composant par fichier** `.vue`.
- Quand une page ou un layout grossit, **extraire des composants dédiés** dans `web/src/components/<domaine>/` plutôt que de garder de grands blocs inline.

## Backend

- **Une responsabilité métier par fichier** (services, contrôleurs, jobs, helpers) : un fichier par ressource (`notes_service.ts`, `tokens_controller.ts`).
- Un service, contrôleur ou job qui grossit se **découpe par fonction métier**. Pas de « fichiers fourre-tout » qui mélangent des sujets sans rapport.
