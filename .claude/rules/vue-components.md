---
description: Conventions des composants Vue 3 de la SPA (script setup, props typées, taille, composants génériques)
paths:
  - "web/src/**/*.vue"
  - "web/src/**/*.ts"
---

# Composants Vue

- `<script setup lang="ts">` systématiquement ; jamais d'Options API.
- Props typées `defineProps<Props>()` (+ `withDefaults`), événements typés `defineEmits<{ … }>()` ; pas d'`any`.
- Ordre dans le script : composables d'abord, logique locale ensuite.
- **Aucune logique métier dans les composants ni les templates** : composable, store Pinia ou helper testé.
- États de chargement, vide et erreur gérés explicitement ; clés uniques et stables dans les `v-for`.
- **Taille** : viser moins de 150 lignes, **250 lignes au maximum** ; au-delà, extraire des sous-composants. Écran à onglets : un composant par onglet dans `web/src/components/<domaine>/<écran>/tabs/`.
- **Extraire les composants génériques** : dès qu'un groupe de balises se répète (label/champ/erreur, bouton, carte, badge…) ou pourrait servir ailleurs, l'extraire dans `web/src/components/base/` plutôt que de dupliquer markup et classes Tailwind. Paramétré par props + slots ; générique (`<script setup lang="ts" generic="T">`) quand le `v-model` doit garder le type du champ. Deux copies d'un même bloc = un composant à créer.
- Arborescence : pages dans `web/src/pages/<domaine>/`, composants dans `web/src/components/`, composables dans `web/src/composables/`, stores dans `web/src/stores/`.
- Accessibilité de base : éléments sémantiques, libellés, navigation clavier, zones tactiles de 44 px au moins.
