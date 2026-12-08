# 2026-12-08 — Phase 5 : PWA hors ligne

Partie « hors ligne » de la phase 5 (SPEC §7) : service worker, manifeste, stockage persistant, réglages, mises à jour et tests Playwright hors ligne. L'export ZIP fait l'objet de son propre fichier de changelog.

## Service worker (vite-plugin-pwa 2.0, Workbox 7.4)

- Stratégie `generateSW`, `registerType: 'prompt'`, enregistrement par l'application (`injectRegister: false`, `useRegisterSW` de `virtual:pwa-register/vue`). Désactivé en développement : `pnpm dev` n'a pas de service worker.
- Précache de toute la coquille : `**/*.{html,js,css,woff2,svg,ico}`, plus les icônes du manifeste, `apple-touch-icon.png`, les favicons PNG et `manifest.webmanifest` ajoutés par le plugin. Grammaires Shiki, Mermaid et KaTeX compris ; seules les polices `woff2` (pas les doublons `woff` ni `ttf`). Build actuel : 589 entrées, environ 18,2 Mo.
- `maximumFileSizeToCacheInBytes` : 2 Mio (le plus gros fichier, le module ELK de Mermaid, fait environ 1,5 Mo). Au-delà, le build échoue : aucun fichier ne peut sortir du précache sans bruit.
- Navigation : repli sur `index.html`, jamais pour `/api/` (`navigateFallbackDenylist`). Aucun cache d'exécution de l'API : les données vivent dans Dexie.
- Configuration dans `web/build/pwa_config.ts` (testée), branchée dans `web/vite.config.ts`.

## Manifeste et `<head>`

- Manifeste construit depuis `shared/src/brand.ts` : nom, nom court, description (slogan de la langue par défaut), `lang`, `id`, `start_url` et `scope` à `/`, `display: standalone`, couleurs de thème et de fond, icônes 192, 512 et 512 « maskable ».
- `themeColors.dark` ajouté dans `brand.ts` (cacao) : `index.html` a deux balises `theme-color`, claire et sombre (`media="(prefers-color-scheme: …)"`), remplies par le plugin de marque (`%THEME_COLOR%`, `%THEME_COLOR_DARK%`).

## Comportements

- Mises à jour : bandeau « Nouvelle version disponible. — Recharger » (zone `role="status"`), jamais de rechargement automatique en pleine saisie. « Recharger » enregistre d'abord le brouillon ouvert, puis active la nouvelle version ; un onglet resté ouvert vérifie s'il y a une nouvelle version toutes les heures. Notice discrète, refermable, « L'application est prête à fonctionner hors ligne ».
- Stockage persistant : `navigator.storage.persist()` demandé une seule fois par appareil, au premier lancement après connexion, seulement si le stockage n'est pas déjà persistant (clé `storage.persistRequested`). Tolère l'absence de l'API.
- Réglages : nouvelle route `/settings` (nom `settings`, connexion requise), lien « Réglages » en bas de la barre latérale, retour aux notes. `/` devient la mise en page connectée (en-tête, ouverture de la base locale, synchronisation) avec deux enfants : les notes (`home`) et les réglages (`settings`).
- Section « Stockage et hors ligne » : stockage persistant (accordé, non accordé, non pris en charge) avec explication et bouton « Demander à nouveau » en cas de refus, espace utilisé sur le quota (`navigator.storage.estimate()`), bouton « Exporter tout ».
- Session hors ligne : vérifiée sans changement nécessaire. Ouverte hors ligne depuis le service worker, l'application utilise le profil en cache (garde du routeur et `auth.load`).

## Tests

- Vitest : configuration PWA et manifeste, plugin de marque, `brand.ts`, helpers `storage_persistence` et `byte_size`, composables `useStoragePersistence`, bandeau de mise à jour (module virtuel simulé), section et page des réglages, lien de la barre latérale, page d'accueil (route des réglages, demande de stockage persistant).
- Playwright : nouveau projet `pwa` sur le build de production servi par `vite preview` (port 4173, `/api` relayé), dans `web/e2e/offline.spec.ts` :
  - hors ligne : rechargement, création et modification d'une note, persistance après un autre rechargement, indicateur « Hors ligne », puis synchronisation au retour du réseau et note visible depuis un autre navigateur ;
  - rendu hors ligne du code coloré, des formules et d'un diagramme Mermaid ;
  - réglages accessibles hors ligne ;
  - manifeste ;
  - bandeau de mise à jour, avec un `sw.js` modifié pour simuler un déploiement.
- Le projet `chromium` existant ignore ces tests ; `pnpm test:e2e` lance les deux projets.

## Fichiers

- Créés : `web/build/pwa_config.ts`, `web/src/components/app/UpdateBanner.vue`, `web/src/composables/useAppUpdate.ts`, `web/src/composables/useStoragePersistence.ts`, `web/src/helpers/storage_persistence.ts`, `web/src/helpers/byte_size.ts`, `web/src/pages/app/SettingsPage.vue`, `web/src/components/settings/SettingsSection.vue`, `web/src/components/settings/StorageSection.vue`, `web/src/locales/{fr,en}/pwa.json`, `web/src/locales/{fr,en}/settings.json`, `web/e2e/offline.spec.ts` et les specs correspondantes.
- Modifiés : `shared/src/brand.ts`, `web/build/brand_plugin.ts`, `web/index.html`, `web/vite.config.ts`, `web/env.d.ts`, `web/playwright.config.ts`, `web/src/App.vue`, `web/src/router/index.ts`, `web/src/pages/app/HomePage.vue`, `web/src/components/sidebar/AppSidebar.vue`, `web/src/locales/index.ts`, `README.md`.
- Dépendances de développement : `vite-plugin-pwa` 2.0.0, `workbox-window` 7.4.1.
