# 2026-12-28 : des icônes pour les fonctionnalités du site

- Page d'accueil du site (fr et en), section « Et tout le reste, déjà là » : chaque carré de couleur porte une icône qui illustre la fonctionnalité (modèles, carnets, historique, import et export, double authentification, statistiques, présentation, plugins). Elles sont décoratives, masquées aux lecteurs d'écran, et suivent la couleur du texte du thème choisi.
- Chaque fonctionnalité de `site/src/i18n/messages.ts` nomme son icône (`icon`) ; `FeatureIcon.astro` la dessine avec Lucide, la famille d'icônes de l'application.
- Dépendance ajoutée au site : `@lucide/astro`. Les SVG sont écrits dans la page au build, sans script.

## Fichier créé

- `site/src/components/FeatureIcon.astro`
