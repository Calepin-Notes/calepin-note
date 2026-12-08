---
description: pnpm est le seul gestionnaire de paquets du monorepo
---

# pnpm uniquement

- Toujours `pnpm` (workspaces `server`, `web`, `shared`) ; jamais `npm`, `npm run`, `npx` pour une dépendance du projet, ni `yarn`.
- Commandes ciblées : `pnpm --filter <paquet> <script>`. Scripts racine : `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, `pnpm format`.
- Ajouter une dépendance dans le bon paquet (`pnpm --filter web add …`), jamais à la racine sauf outillage commun.
