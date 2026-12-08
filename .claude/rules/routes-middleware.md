---
description: Routes découpées et nommées par domaine ; contrôle d'accès par middleware sur les routes, jamais dupliqué dans les contrôleurs
paths:
  - "server/start/routes.ts"
  - "server/start/routes/**/*.ts"
  - "server/start/kernel.ts"
  - "server/app/controllers/**/*.ts"
  - "server/app/middleware/**/*.ts"
---

# Routes et middleware

## Organisation des routes

- Routes découpées par domaine dans `server/start/routes/<domaine>.ts` (auth, account, sync, notes, tokens, export, mcp…), importées depuis `server/start/routes.ts`.
- Groupes de routes par domaine ou par exigence d'authentification.
- Chaque route est **nommée** `ressource.action` (`notes.revisions.index`, `tokens.store`).
- Chemins conformes à SPEC §9 (`/api/auth/*`, `/api/sync/*`, `/api/tokens`, `/api/export`, `/mcp`…).

## Contrôle d'accès par middleware

- L'authentification et les exigences d'accès larges se configurent **sur les routes** avec les middlewares nommés (`server/start/kernel.ts` → `router.named`) : `auth()` (session), `guest()`, middleware d'authentification par jeton et de portée (`read` / `read_write`) pour le MCP, inscription ouverte (`REGISTRATION_OPEN`), limitation de débit (`.use(throttleX)`).
- **Ne pas** répéter `if (!auth.user)` ou un test de portée dans le contrôleur quand toutes les routes qui y mènent passent déjà par le bon middleware ; le contrôleur utilise l'utilisateur garanti par la pile.
- Enchaînement : `auth()` d'abord, puis le middleware plus spécifique.
- Les règles fines (appartenance d'une entité) ne sont pas dans le middleware : elles passent par la portée propriétaire du service (voir `owner-scope`).

## Nouvelle zone protégée

1. Ajouter ou réutiliser un middleware dans `server/app/middleware/`.
2. L'enregistrer dans `server/start/kernel.ts` (vérifier les effets de bord avant toute modification de ce fichier).
3. L'appliquer au **groupe ou à la route**.
4. Tester l'autorisation au niveau middleware ou par un test functional de la route, pas en copiant des `if` dans le contrôleur.

Route sans middleware historique : la faire entrer dans un groupe protégé, ou justifier explicitement un contrôle ponctuel.
