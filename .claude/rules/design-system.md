---
description: Usage obligatoire du design system (composants base, jetons de marque, icônes) et catalogue tenu à jour
paths:
  - "web/src/**/*.vue"
  - "web/src/**/*.css"
  - "shared/src/brand.ts"
---

# Design system

Référence visuelle : `docs/brand-brief.md` et SPEC §8 bis. Jetons de couleur déclarés une seule fois dans `shared/src/brand.ts` et dans la configuration Tailwind 4 (`@theme`).

## Utilisation

- Toute page utilise les composants génériques de `web/src/components/base/` (en-tête de page, section, carte, bouton, champs, menu, état vide…) plutôt que du markup refait à la main.
- Couleurs, typographie, rayons et espacements uniquement par les **jetons** du design system (`accent`, `accent-strong`, `surface-muted`, `page`, `ink`…). **Interdit dans du code neuf** : couleur Tailwind par défaut (`gray-*`, `slate-*`, `red-*`…), hex en dur, `style="background: #…"`, valeurs arbitraires (`text-[13px]`, `tracking-[…]`), couleur hors palette.
- Texte : 14 px sous un seul nom, `text-sm`. Titres par niveau (`text-title-page`, `-screen`, `-section`, `-group`), jamais une taille et une graisse choisies au cas par cas (`docs/brand-brief.md` §5).
- Le thème (mode sombre, `darkColors` dans `shared/src/brand.ts`) bascule en **redéfinissant des variables**, pas en ajoutant des classes : ne pas semer de classes `dark:` ; si l'on en a besoin, c'est qu'un jeton manque.
- Respecter les contrastes du brief (4,5:1 pour le texte courant ; jamais de petit texte clair sur `accent`, utiliser `accent-strong`) ; une information ne repose jamais sur la couleur seule.
- Icônes : Lucide (`lucide-vue-next`), au trait ; jamais d'emoji ni de glyphe texte en guise d'icône.
- Bouton à icône : `BaseIconButton`, `BaseMenu` ou `BasePopover`, qui montrent leur `label` et leur raccourci (`binding`) dans une infobulle. Pas d'attribut `title` sur un bouton, ni de raccourci écrit dans son libellé : `useBindingHint` donne les touches en vigueur, celles de l'utilisateur comprises.
- Styles d'éléments dans `@layer base` de la feuille principale, jamais de règle non layerée qui écraserait les utilitaires Tailwind.
- Polices auto-hébergées, jamais de CDN.
- Le nom du produit, le slogan et les couleurs viennent de `shared/src/brand.ts`, jamais écrits en dur (SPEC §1).

## Catalogue obligatoire

- La section « Dans tous les thèmes » montre une famille de composants dans les 12 thèmes à la fois : y ajouter le nouveau composant (`DesignSample.vue`), sauf s'il s'ouvre par-dessus la page.
- Tout composant ajouté dans `web/src/components/base/` est ajouté à la page catalogue du design system (route de développement `/design-system`) avec ses variantes pertinentes (props, slots, états `disabled`, `invalid`…) et un exemple nominal.
- Tout composant générique a au moins un test Vitest (`test()`).
- Tâche non terminée tant que les tests et `pnpm typecheck` ne passent pas. Après une modification de jetons, vérifier le catalogue.
