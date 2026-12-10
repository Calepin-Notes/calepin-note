# 2026-12-08

## Phase 6 : recherche plein texte locale (SPEC §8.5)

### Comportement

- **Champ de recherche** dans la barre d'outils de la liste des notes (`NoteSearchField.vue`), sous le titre de la vue. La recherche se fait entièrement en local (Dexie, hors ligne compris) et filtre la **vue courante** : « Toutes les notes » cherche partout, un carnet dans le carnet, un tag dans ses notes, un statut dans ses notes, la corbeille dans la corbeille, les conflits dans les copies de conflit. L'espace de travail actif borne toujours la recherche.
- **Syntaxe** (analyseur pur `shared/src/helpers/search_query.ts`, réutilisable par l'outil de recherche MCP de la phase 7) :
  - mots simples : tous doivent être présents (ET), dans le titre ou le corps ; casse et accents ignorés (« cafe » trouve « Café ») ; le **dernier mot en cours de frappe** est cherché comme préfixe (« meet » trouve « meeting » tant qu'aucun espace ne suit) ;
  - `"expression entre guillemets"` : suite exacte de caractères (casse, accents et retours à la ligne ignorés) ; un guillemet non fermé court jusqu'à la fin ;
  - `title:` et `body:` : limitent un mot ou une expression au titre ou au corps (`title:plan`, `body:"date limite"`) ;
  - `tag:nom` : notes portant ce tag (nom exact, casse, accents et `#` initial ignorés) ;
  - `status:` : clé (`active`, `on_hold`, `onhold`…) ou libellé dans l'une des deux langues (`status:"en attente"`, `status:actif`) ;
  - `book:nom` : notes du carnet de ce nom **et de ses sous-carnets** (valeur entre guillemets si elle contient des espaces) ; plusieurs carnets du même nom sont tous pris ;
  - `-` devant un mot, une expression ou un qualificateur exclut (`-brouillon`, `-"ancien plan"`, `-tag:perso`, `-book:Archives`) ;
  - qualificateur inconnu (`http:`, `12:30`) : gardé comme texte ; morceaux incomplets (`tag:`, `-` seul, `""`) ignorés ; un nom de carnet, de tag ou de statut inconnu ne donne aucun résultat (et n'exclut rien en négatif).
- **Combinaison avec la vue** : les qualificateurs s'ajoutent à la vue (ET), **sauf un `book:` positif dans une vue carnet**, qui remplace le carnet de la vue (on cherche alors dans le ou les carnets nommés, pas dans leur intersection avec la vue). Dans une vue tag, statut ou corbeille, `book:` restreint la vue.
- **Tri** : l'ordre choisi par l'utilisateur (date de modification, de création, titre ; épinglées en tête) est conservé pendant une recherche, comme dans l'application de référence ; pas de tri par pertinence.
- **Compteur** de la barre d'outils = nombre de résultats ; « Tout sélectionner » ne coche que les résultats.
- **Surlignage** : termes marqués (`<mark>`, fond `sun` et texte gras, jamais la couleur seule) dans le titre des résultats ; sous le titre, l'extrait habituel est remplacé par une ligne du corps autour de la première occurrence (avec « … » aux coupures). Dans l'**aperçu** de la note ouverte, les termes cherchés dans le corps sont marqués par l'API CSS Custom Highlight (surlignage `note-search`, même style que la recherche dans l'aperçu) ; à l'ouverture de la recherche de l'aperçu (Ctrl/Cmd+F) avec un champ vide, celui-ci reprend le premier terme pour sauter d'une occurrence à l'autre.
- **Session** : la requête n'est pas enregistrée ; elle survit à l'ouverture d'une autre note et au changement de vue, pas à un rechargement ni à une déconnexion (changement de compte : champ vidé).
- **Clavier** : Échap dans le champ vide la requête (sans effet et laissé passer si le champ est déjà vide) ; bouton « Effacer la recherche » quand une requête est saisie. Aucun raccourci global n'est enregistré ici : le store expose `focusSearch()` pour la palette et les raccourcis.
- **Résultat vide** : message « Aucune note ne correspond à « … » ».

### Index et performances (SPEC §12)

- Index MiniSearch 7.2 (`minisearch`, ajouté à `web`) sur le titre et le corps, tenu dans la classe `NoteSearchIndex` (`web/src/helpers/search_index.ts`). Il est **construit à la première recherche de la session** (pas au démarrage), puis mis à jour note par note : seules les notes dont `updated_at` a changé sont réindexées (`replace`), les notes disparues retirées (`discardAll`) ; ni la frappe dans une note ni un tirage de synchronisation ne reconstruisent tout.
- Copie « repliée » de chaque note de même longueur que l'original (`foldKeepingOffsets`) pour les expressions et l'extrait sans recalcul à chaque frappe.
- Mesure indicative (Vitest, 5 000 notes de 300 mots) : construction ≈ 1 s une fois, puis 5 à 20 ms par frappe, réindexation d'une note modifiée ≈ 2 ms.

### Fichiers

- Créés : `shared/src/helpers/search_query.ts` (`parseSearchQuery`, `isBlankSearch`, `searchQualifiers`, types `SearchQuery`, `SearchTerm`, `SearchFilter`), exporté par `shared/src/index.ts` ; `web/src/helpers/search_text.ts` (`foldKeepingOffsets`, `containsPhrase`, `firstMatchIndex`, `matchSnippet`, `highlightSegments`) ; `web/src/helpers/search_index.ts` (`NoteSearchIndex`) ; `web/src/helpers/search_filters.ts` (`nameKey`, `statusNames`, `filterPredicates`) ; `web/src/helpers/note_search.ts` (`matchingNoteIds`, `keepMatches`, `targetsNotebooks`, `highlightTerms`) ; `web/src/stores/search.ts` (`useSearchStore` : `query`, `active`, `parsed`, `highlights`, `matchingIds`, `replacesNotebookScope`, `snippetOf()`, `clear()`, `focusSearch()`, `focusRequests`) ; `web/src/components/notes/NoteSearchField.vue`, `HighlightedText.vue`.
- Modifiés : `stores/navigation.ts` (`visibleNotes` filtré par la recherche, vue cherchée `searchedView`), `NoteListToolbar.vue`, `NoteList.vue` (message sans résultat, surlignage, extrait), `NoteListItem.vue` (props `highlight`, `snippet`), `NotePreview.vue` (prop `highlightTerms`), `NoteBody.vue`, `composables/usePreviewSearch.ts` (troisième paramètre `terms`), `styles/main.css` (`::highlight(note-search)`).
- Traductions : clés `notes.search.{label, placeholder, hint, clear, noResults}` en français et en anglais.

### Tests

- Vitest : `search_query.spec.ts` (shared), `search_text.spec.ts`, `search_index.spec.ts`, `search_filters.spec.ts`, `note_search.spec.ts`, `stores/search.spec.ts`, `NoteSearchField.spec.ts`, `HighlightedText.spec.ts` ; cas ajoutés à `NoteList.spec.ts`, `NoteListItem.spec.ts`, `NoteListToolbar.spec.ts`, `usePreviewSearch.spec.ts`.
- Playwright : `web/e2e/search.spec.ts` (qualificateur `tag:`, expression, exclusions, surlignage dans la liste, recherche après rechargement depuis Dexie, message sans résultat, Échap et bouton d'effacement, requête conservée entre les vues, surlignage dans l'aperçu).

## Correctifs de revue

- **Index construit en tâche de fond** : l'index n'est plus construit d'un bloc à la première frappe. Dès l'ouverture de la bibliothèque, les notes sont indexées par lots de 250 pendant les temps morts du navigateur (`requestIdleCallback`, repli sur `setTimeout` sous Safari) ; quelques notes modifiées (frappe, petit tirage) sont indexées aussitôt. Une recherche lancée avant la fin termine la construction immédiatement : les résultats ne sont jamais partiels. Nouveaux helpers `web/src/helpers/idle.ts` (`whenIdle`) et `web/src/helpers/search_indexer.ts` (`createSearchIndexer`) ; `NoteSearchIndex.update(notes, limit)` accepte une taille de lot et `staleCount(notes)` compte les notes à réindexer.
- **Version d'une note indexée** : `revision` + `updated_at` (`noteVersion`), et non plus `updated_at` seul (une note tirée du serveur avec la même date est réindexée).
- **Extraits mis en cache** : `NoteList.vue` calcule les extraits dans un `computed` (carte id → extrait, seulement pendant une recherche) au lieu d'appeler `snippetOf` à chaque rendu.
- **Repliement unifié** (`web/src/helpers/text_fold.ts` : `foldText`, `foldWithOffsets`, `sourceIndex`) pour la recherche, l'aperçu, les liens `[[`, la palette et les menus : minuscules, seules les marques combinantes (`\p{M}`) retirées, tout blanc remplacé par une espace. Une syllabe hangul reste entière (« 한 » ne correspond plus à « 하 »), les accents décomposés (NFD) sont repliés, et une expression `"a b"` trouvée sur « a⏎b » est aussi surlignée. Les correspondances sont ramenées aux positions du texte d'origine (tableau de décalages gardé seulement quand le repliement change la longueur). Supprimés : `foldKeepingOffsets`, les `foldText` de `fuzzy.ts` et `note_link_query.ts` ; `fuzzyMatch` donne des positions UTF-16 du texte d'origine et `matchedSegments` garde une lettre avec ses accents.
- **Termes avec ponctuation** (`foo-bar`) : surlignés et cités dans l'extrait mot par mot, avec le découpage de MiniSearch (`searchWords`), comme ils sont trouvés.
- **Changement de compte** : la reconstruction en attente est annulée ; test vérifiant que les notes du compte précédent ne sont plus trouvées.
- Tests : `text_fold.spec.ts`, `idle.spec.ts`, `search_indexer.spec.ts` (minuteries simulées), cas ajoutés à `search_index.spec.ts`, `note_search.spec.ts`, `search_text.spec.ts`, `text_search.spec.ts`, `fuzzy.spec.ts`, `fuzzy_highlight.spec.ts`, `stores/search.spec.ts`.
- Hors périmètre : la virtualisation de la liste des notes (suivie dans une issue à part).
- **Commande « Rechercher dans les notes » (Ctrl/Cmd+Maj+F) depuis une liste masquée** : si la colonne de la liste des notes est repliée ou si le mode sans distraction est actif, la commande quitte ce mode et réaffiche la liste avant de donner le focus au champ de recherche. La demande de focus est désormais un état en attente (`search.focusPending`, consommé par `focusTaken`) et non plus un compteur : `NoteSearchField.vue` la prend aussi à son montage, quand il apparaît après la demande. Tests : `app_commands.spec.ts`, `NoteSearchField.spec.ts`, `stores/search.spec.ts`.
