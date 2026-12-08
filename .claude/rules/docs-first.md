---
description: Consulter la documentation officielle à jour avant d'implémenter du code lié à un framework ou une bibliothèque
---

# Documentation officielle d'abord

Avant d'implémenter ou de modifier du code lié à un framework, consulter sa documentation **actuelle** :

1. **Backend** : AdonisJS 7 (https://docs.adonisjs.com/) pour routing, requêtes, validation (VineJS), auth/session/CSRF, Lucid, transformers, i18n, mail, limiter, tests (Japa : https://japa.dev/docs).
2. **Frontend** : Vue 3, Vue Router, Pinia, vue-i18n, Tailwind CSS 4, Dexie, Vitest, Playwright.
3. **Autres outils de la SPEC** : SDK MCP TypeScript officiel, vite-plugin-pwa / Workbox, CodeMirror 6, Tauri 2 : toujours la doc à jour, jamais la mémoire (SPEC §2).

## Comportement attendu

- Vérifier API, conventions et bonnes pratiques dans la doc avant d'écrire le code ; utiliser la dernière version stable lors d'une installation.
- En cas de doute sur un usage, chercher la réponse dans la doc avant de proposer une solution.
- Pour du code métier pur, sans dépendance directe au framework, la consultation peut être ciblée.
