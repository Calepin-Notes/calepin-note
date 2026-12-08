# 2026-12-08

## Phase 5 : correctifs de la revue (PWA, réglages, export)

### Export

- **Dates hors plage du ZIP** : le format ZIP (DOS) ne connaît que les dates de 1980 à 2099 et fflate refusait toute l'archive au-delà (horloge d'appareil remise à 1970, date future). Nouveau helper `web/src/helpers/zip_timestamp.ts` (`zipTimestamp(iso, now)`, `ZIP_MIN_DATE`, `ZIP_MAX_DATE`) : date ramenée dans [1980-01-01, 2099-12-31], date invalide ou absente remplacée par l'heure courante (elle-même bornée). Appliqué aux fichiers et aux dossiers de `export/zip.ts`.
- **En-tête `notebook` sans ambiguïté** : `notebook` est désormais une **liste YAML** du chemin, un nom par élément (`notebook:` puis `  - "Travail"`, `  - "Projets"` ; `notebook: []` si le carnet a disparu). Un carnet nommé « A / B » (`["A / B"]`) ne se confond plus avec le sous-carnet « B » de « A » (`["A", "B"]`). `ExportFile.notebook` et `NoteFrontMatter.notebook` deviennent des tableaux de noms (`shared/src/helpers/export_layout.ts`, `front_matter.ts`).
- `exportLayout()` découpé : nouvelle fonction exportée et testée `orphanNotes()` (notes dont le carnet n'a pas de dossier, placées à la racine d'un export complet).
- **HTML exporté** : balise `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src * data:">` (constante `EXPORT_CONTENT_SECURITY_POLICY` de `helpers/html_document.ts`), placée avant tout contenu. Les styles en ligne (feuille intégrée, couleurs Shiki, `<style>` des diagrammes Mermaid), le MathML et le SVG restent affichés ; aucun script ne peut s'exécuter. Titre et corps hostiles (`</title><script>…`, `<img onerror=…>`) vérifiés inertes en Vitest et dans le navigateur (fichier ouvert depuis le disque).
- **Un export à la fois, visiblement** : les entrées d'export des menus d'une note et d'un carnet sont désactivées pendant un export en cours. `BaseMenu` accepte `disabled` sur un élément (`aria-disabled`, reste atteignable au clavier, sans effet au clic).
- **Message d'échec** : le message affiché est toujours le message traduit ; la raison technique de la bibliothèque est repliée dans un `<details>` « Détails techniques » (clé `export.details`, remplace `export.failureDetail`).

### Application et réglages

- **Raccourcis** : `useNoteShortcuts` et `useEditorShortcuts` sont déplacés de `HomePage.vue` (layout connecté) vers `AppShell.vue` (écran des notes). Sur `/settings`, Ctrl+D ne duplique plus la note cachée, Ctrl+Maj+D ne masque plus l'en-tête et Ctrl+P n'est plus intercepté. Le mode sans distraction ne masque l'en-tête que sur l'écran des notes.
- **Stockage persistant** : nouvel état partagé `stores/storage.ts` (`useStorageStore` : `state`, `usage`, `requesting`, `refresh()`, `request()`, `requestOnFirstLaunch()`). La demande du premier lancement ne rejette plus si `localStorage` est inaccessible (l'état est alors seulement lu), et une page Réglages ouverte pendant la demande affiche la réponse dès qu'elle arrive au lieu de rester sur « Non accordé ». `useStoragePersistence` s'appuie sur ce store.
- **Mise à jour de l'application** (`useAppUpdate`) : le rechargement n'a lieu qu'après l'enregistrement réussi du brouillon ; en cas d'échec, le bandeau reste affiché avec un message traduit (`pwa.update.failed`) et le bouton redevient utilisable (`reloading` remis à faux dans tous les cas, plus de rejet non géré). La vérification horaire de nouvelle version est arrêtée à la destruction du composable.
- `BaseButton` accepte une prop `to` et rend alors un `RouterLink` avec le même style ; utilisé pour « Retour aux notes » des réglages (catalogue `/design-system` mis à jour).

### PWA

- `navigateFallbackDenylist` : `/^\/api\//` et `/^\/mcp$/` (constante `NAVIGATE_FALLBACK_DENYLIST` de `web/build/pwa_config.ts`), comme les chemins exclus du repli SPA par `server/start/routes/spa.ts`.
- Couleurs sombres : le manifeste n'a pas de champ standard pour le mode sombre ; il garde la paire claire (écran de démarrage), la paire sombre passant par `<meta name="theme-color" media="(prefers-color-scheme: dark)">`. Documenté dans `pwa_config.ts` et dans la section « Hors ligne (PWA) » du README.

### Tests

- Nouveaux fichiers : `helpers/zip_timestamp.spec.ts`, `composables/useAppUpdate.spec.ts`, `stores/storage.spec.ts`.
- Cas de non-régression ajoutés : export d'une note datée de 1970, dossiers avec une horloge hors plage, raccourcis sans effet sur les réglages, en-tête conservé en mode sans distraction sur les réglages, réglages mis à jour par la demande du premier lancement, menus d'export désactivés, CSP et contenu hostile, liste `/mcp` du service worker.
- Playwright : `editor.spec.ts` (raccourcis sans effet sur les réglages, après rechargement), `export.spec.ts` (fichier HTML ouvert depuis le disque sans violation de CSP, rendu Shiki, MathML et Mermaid ; titre et corps hostiles inertes ; en-tête `notebook` en liste). L'attente fixe d'une seconde d'`offline.spec.ts` est commentée comme borne volontaire d'une assertion négative.
