# 2026-12-18

## Réglages en onglets : suites de la relecture (#244)

Corrections relevées à la relecture de #242 (réglages en onglets, #235), fusionnée avant elles.

- **Onglets gardés en mémoire** (`KeepAlive` dans `SettingsPage.vue`) : ce qui a été tapé dans un onglet (nouvelle adresse e-mail, mots de passe, réglages de l'assistant) reste en place après un passage par un autre onglet, et la liste des jetons n'est plus rechargée à chaque retour.
- **Chargement à la demande** : chaque onglet est chargé à sa première ouverture (`defineAsyncComponent`) ; le PWA les précache tous, ils s'ouvrent hors ligne.
- **Défilement vers une section** appelée par son ancre (`#templates`, `#shortcuts`) à l'ouverture et au retour sur son onglet : composable `web/src/composables/useAnchorScroll.ts`, qui remplace le code recopié dans `TemplatesSection.vue` et `ShortcutsSection.vue`.
- La commande « Réglages » (`mod+,`) ne change plus d'onglet quand les réglages sont déjà ouverts.
- L'onglet ouvert est marqué `aria-current="page"` par `RouterLink` lui-même ; commentaires du routeur déplacés sur les bonnes routes.

Vérifications :
- Vitest : `useAnchorScroll` (montage, sans ancre, retour d'un onglet gardé en mémoire), saisie gardée d'un onglet à l'autre (échoue sans `KeepAlive`), commande « Réglages » déjà dans les réglages.
- Playwright : saisie gardée après un passage par un autre onglet (`settings_tabs.spec.ts`) ; suite complète verte, hors ligne compris.
