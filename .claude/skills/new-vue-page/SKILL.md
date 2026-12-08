---
name: new-vue-page
description: Crée une nouvelle page de la SPA Vue 3 (route Vue Router, page en script setup, composants, données Dexie via store Pinia, i18n fr+en, tests Vitest et Playwright). Ex. /new-vue-page settings/tokens
---

# Nouvelle page Vue : $ARGUMENTS

Lis une page voisine de `web/src/pages/`, son test, la configuration du routeur et SPEC §8 pour l'écran concerné.

## Étapes

1. **Types** — si les données ne sont pas triviales, types dans `@calepin/shared` (entités) ou dans `web/src/` (état d'écran) ; jamais d'`any`.
2. **Route** — dans `web/src/router/` : chemin, **nom** `ressource.action` (ex. `settings.tokens`), composant chargé à la demande (`() => import(...)`), `meta` d'authentification si la page est réservée aux connectés ; garde de navigation centralisée, pas de contrôle dans la page.
3. **Page** — `web/src/pages/<chemin>.vue` :
   - `<script setup lang="ts">`, `const { t } = useI18n()` ;
   - données lues dans un **store Pinia / Dexie**, jamais `fetch` ; mutations via le store (outbox) ou, hors entités synchronisées, via le client API unique ;
   - aucun texte en dur ; composants `base/` du design system, icônes Lucide ;
   - états chargement / vide / erreur ;
   - **250 lignes au maximum** : extraire dans `web/src/components/<domaine>/` (onglets : un composant par onglet dans `…/tabs/`).
4. **Navigation** — liens internes par `<RouterLink>` / `router.push`.
5. **i18n** — `web/src/locales/fr/<namespace>.json` et `web/src/locales/en/<namespace>.json` en même temps (créer le fichier s'il n'existe pas).
6. **Tests** —
   - Vitest + `@vue/test-utils` : rendu, interactions, appels au store ;
   - Playwright : parcours réel et persistance après rechargement (et hors ligne si l'écran doit fonctionner sans réseau, SPEC §12).
7. **Changelog** — `docs/changelog/YYYY-MM-DD-HHMM-<slug>.md`.

## Checklist

- [ ] Route nommée, chargée à la demande, protégée par `meta` si besoin
- [ ] Zéro texte en dur, clés fr + en
- [ ] Aucun `fetch` dans la page ni ses composants
- [ ] Page < 250 lignes
- [ ] `pnpm --filter web test && pnpm test:e2e && pnpm typecheck && pnpm lint` OK
- [ ] Changelog créé
