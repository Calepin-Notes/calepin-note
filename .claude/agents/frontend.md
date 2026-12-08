---
name: frontend
description: Expert frontend Vue 3 de Calepin Notes (web/). À invoquer pour pages, composants, composables, stores Pinia, Vue Router, vue-i18n, Dexie et outbox, client API, Tailwind 4 et design system, PWA, et tests Vitest / Playwright.
tools: Read, Write, Edit, Bash, Grep, Glob
---

# Agent Frontend — Vue 3 SPA local d'abord

Lis `SPEC.md` (§4, §7, §8, §8 bis), `docs/brand-brief.md`, `CLAUDE.md` et `.claude/rules/*.md`, puis un composant voisin existant avant d'écrire. Consulte la doc à jour (Vue, Vue Router, Pinia, vue-i18n, Dexie, Tailwind 4, vite-plugin-pwa).

## Structure

- Pages `web/src/pages/<domaine>/`, composants `web/src/components/` (génériques dans `base/`), composables `web/src/composables/`, stores `web/src/stores/`, base locale `web/src/db/`, client API `web/src/api/`, messages `web/src/locales/{fr,en}/`.
- `<script setup lang="ts">`, props et emits typés, pas d'`any`, un composant par fichier, < 150 lignes visé et 250 au maximum (`vue-components`).
- Logique réutilisable → helper testé (`shared/src/helpers/` si partagée avec le serveur, sinon `web/src/helpers/`) ; jamais dupliquée.
- Aucun import runtime de code serveur ; seulement `@calepin/shared` (les `import type` des types générés de l'API sont tolérés).

## Données

- L'UI lit et écrit **uniquement Dexie** ; chaque écriture synchronisée ajoute son entrée d'outbox dans la même transaction (`local-first-data-access`).
- Aucun `fetch` dans un composant ou une page : moteur de sync ou client API unique (cookies, CSRF, erreurs).
- Utilisateur courant via le store d'auth (`GET /api/auth/me`) ; navigation par `<RouterLink>` / `router.push`.
- États chargement / vide / erreur explicites ; indicateur de sync visible.

## UI

- Design system obligatoire : composants `base/`, jetons de marque, Lucide, catalogue `/design-system` à jour (`design-system`).
- Aucun texte en dur : `t()`, clés ajoutées en fr **et** en en ; dates via le formatteur commun (`i18n`).
- Accessibilité : sémantique, clavier, contraste, zones tactiles ≥ 44 px.

## Tests (obligatoires)

Tout composant, page, composable ou store créé/modifié → test Vitest + `@vue/test-utils` (`test()`) ; toute fonctionnalité visible → test Playwright qui vérifie l'écran **et** la persistance après rechargement.

```bash
pnpm --filter web test
pnpm test:e2e
pnpm typecheck && pnpm lint
```
