# 2026-12-22

## Téléphone : en-tête sur une ligne et bouton « Nouvelle note » (#56)

Sur téléphone, l'en-tête et la bannière e-mail occupaient environ la moitié de l'écran. Ordinateur et tablette ne changent pas.

- En-tête d'une ligne, le même sur tous les écrans (`PhoneHeader.vue`) : symbole, synchronisation, recherche (écran des notes), compte.
- Synchronisation (`PhoneSyncButton.vue`) : l'état est une icône qui ouvre l'indicateur complet. Une marque signale les conflits et les éléments non synchronisés. Les problèmes restent annoncés aux lecteurs d'écran, panneau fermé.
- Compte (`AccountMenu.vue`) : adresse, Réglages, Se déconnecter. La langue se change dans Réglages › Compte.
- Bannière de confirmation d'e-mail sur une ligne, masquable jusqu'à la prochaine ouverture.
- Bouton flottant « Nouvelle note » (`NewNoteFab.vue`) sur les carnets et la liste, absent de la corbeille. Le bouton de la barre de la liste disparaît sur téléphone ; le menu des modèles reste.
- Composants de base : slot `header` de `BaseMenu`, `anchor="container"` de `BasePopover`, `dense` de `BaseAlert`. Icônes d'état partagées dans `helpers/sync_icons.ts`.
- Tests : Vitest par composant, Playwright `e2e/mobile.spec.ts`.
