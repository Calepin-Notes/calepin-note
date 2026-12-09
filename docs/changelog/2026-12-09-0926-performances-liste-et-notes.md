# 2026-12-09

## Performances : liste de 5 000 notes et note de 10 000 lignes (phase 8, #49)

Critère SPEC §12 : « La frappe reste fluide dans une note de 10 000 lignes, et la liste reste fluide avec 5 000 notes. » Issues #8, #29 et #27.

### Liste sans corps de notes (#8)

- Nouvelle table Dexie locale `note_summaries` (schéma **version 5**) : tous les champs d'une note sauf `body`, plus `excerpt`. Elle n'est jamais synchronisée ; la mise à niveau la remplit à partir des notes stockées (file d'attente, curseur et bases inchangés).
- Un middleware DBCore (`web/src/db/note_summaries.ts`) la tient à jour dans la même transaction que `notes`, quel que soit l'écrivain (stores, tirage, résultats de poussée, conflits). Décrit dans `docs/sync-protocol.md`.
- `useLibraryStore().notes` contient désormais des résumés (`NoteSummary`, `web/src/helpers/note_summary.ts`) : enregistrer un brouillon ne relit plus le corps de toutes les notes. Nouvelles fonctions `observeNote(id, next)` (requête en direct d'une seule note) et `readNotes(ids)` (lecture des corps à la demande).
- La note ouverte (`navigation.openNote`) vient de sa propre requête en direct ; en changeant de note, la précédente reste affichée jusqu'à la lecture de la suivante (l'éditeur n'est pas recréé).
- Recherche plein texte : l'index lit dans Dexie les corps des notes nouvelles ou modifiées (`staleIds`, `put`, `prune` dans `search_index.ts`, indexeur asynchrone dans `search_indexer.ts`) et garde les corps pour les extraits. Pendant qu'une recherche attend la fin de l'index, les résultats précédents restent affichés : jamais de résultats partiels.
- Liens « [[ » : l'aperçu et les titres d'une note sont lus dans Dexie à la demande.
- Les formats de date `Intl.DateTimeFormat` sont créés une fois par langue, style et fuseau (`shared/src/helpers/date_format.ts`) : c'était le premier coût de l'affichage d'une ligne.

### Liste virtualisée (#29)

- `NoteList.vue` n'affiche que les lignes visibles (`@tanstack/vue-virtual` 3.13.58, composable `useVirtualNoteList`, helpers `virtual_list.ts`) ; chaque ligne porte `aria-setsize` et `aria-posinset`.
- Flèches haut et bas, Début et Fin passent d'une note à l'autre, y compris vers une ligne pas encore affichée ; la note ouverte depuis ailleurs (palette, historique, lien, nouvelle note) est amenée dans la vue.
- Sélection multiple, barre d'actions groupées, glisser-déposer vers les carnets, clignotement des agents, extraits de recherche et épinglage sont conservés ; les extraits ne sont calculés que pour les lignes affichées.

### Découpage du code (#27)

- L'éditeur (CodeMirror) et l'aperçu se chargent à la première ouverture (`web/src/components/lazy.ts`) ; KaTeX est chargé avec l'aperçu et avant un export HTML (`web/src/markdown/math.ts`, `@mdit/plugin-tex` remplace `@mdit/plugin-katex`, même analyse des formules).
- Morceau commun de l'écran des notes : 1 089 ko → 243 ko ; nouveaux morceaux à la demande : éditeur 587 ko, KaTeX 259 ko, aperçu 10 ko. Tous restent précachés par le service worker (tests PWA hors ligne verts).

### Mesures (Playwright, `web/e2e/performance.spec.ts`)

Budgets documentés dans le fichier de test. Avant → après, serveur de développement, Chromium headless :

| Mesure | Avant | Après |
| --- | --- | --- |
| Premier chargement de 5 000 notes | 27–29 s | 1,8–2,0 s |
| Lignes dans la page | 5 000 | 8 |
| Images pendant le défilement (95e centile / pire) | 700 / 933 ms | 17 / 50 ms |
| Ouvrir la dernière note | 20 s | 0,12 s |
| Frappe avec 5 000 notes (moyenne / pire) | 260 / 893 ms | 13 / 20 ms |
| Frappe dans une note de 10 000 lignes (moyenne / pire) | 16 / 30 ms | 15 / 26 ms |

- `web/e2e/seed.ts` : remplit un compte par l'API de sync (lots de 100 mutations).
