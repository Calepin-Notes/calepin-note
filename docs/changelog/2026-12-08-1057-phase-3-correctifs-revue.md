# 2026-12-08 — Phase 3 : correctifs de la revue de code

Corrections issues de la revue de la PR de la phase 3. Chaque point a son test de non-régression (Vitest, et Playwright pour le parcours clavier).

## Sécurité de l'aperçu (`web/src/markdown/`)

- Le contenu des notes est traité comme non fiable (synchronisation, écriture par des agents). Chaque rendu tire un jeton aléatoire posé sur les éléments que le moteur de rendu écrit lui-même (`data-trust`, ou `data-trust-tree` pour un sous-arbre entièrement généré : code, KaTeX, pastilles de couleur, diagrammes).
- Le HTML écrit dans la note perd ses attributs `style` (plus de calque `position: fixed` par-dessus l'application) et les attributs sur lesquels l'aperçu agit (`data-source-line`, `data-action`, `data-note-id`). Une fausse case à cocher ne peut donc plus cocher une autre tâche. Les jetons sont retirés du HTML final.
- `.markdown-preview` est confiné (`contain: layout`, `isolation: isolate`).
- Les liens HTML bruts ouverts dans un nouvel onglet reçoivent `rel="noopener noreferrer"`.
- Les identifiants sont préfixés `user-content-` comme sur GitHub (`SANITIZE_NAMED_PROPS`). Les titres nommés « Title », « Links »… gardent ainsi leur ancre. Les liens internes (`#titre`, notes de bas de page) défilent vers la bonne ancre.
- Un lien mal encodé (`calepin://note/x#%E0`) ne fait plus échouer le rendu (`decodeFragment`).

## Aperçu

- Titres : l'éditeur et l'aperçu tirent leurs titres du même analyseur markdown-it (`markdown/headings.ts`, `headingsFromTokens`). Les slugs concordent désormais, y compris pour un titre contenant un lien, un titre souligné, un titre dans une citation et les notes en fin de ligne Windows.
- Le défilement synchronisé choisit le bloc à la plus grande ligne source précédente (`helpers/source_lines.ts`) : les notes de bas de page, rendues en fin de document, ne le font plus sauter.
- La recherche ignore la copie MathML cachée de KaTeX et ne fait plus défiler l'aperçu à chaque frappe.
- Performances :
  - caches bornés en taille (`helpers/bounded_cache.ts`) ;
  - pas de coloration au-delà de 20 000 caractères par bloc ;
  - un seul rendu supplémentaire après la coloration, donc jamais de boucle.
- Diagrammes :
  - zoom et déplacement conservés pendant la frappe ;
  - rendus suspendus en plein écran ;
  - identifiants SVG uniques pour chaque copie ;
  - fin du déplacement sur `pointercancel`.

## Éditeur

- Liens « [[ » : l'identifiant de la nouvelle note est connu tout de suite, donc le lien est inséré immédiatement, sans attente. Il n'y a plus de position périmée ni de lien écrit dans une autre note. La note est créée en une seule écriture avec son titre (`notes.create(notebookId, { id, title })`), puis ouverte si l'utilisateur est resté sur la note d'origine.
- Mode sans distraction : il exige une note ouverte et se désactive si la note se ferme. Le bouton garde un libellé fixe, et `aria-pressed` indique son état.
- Raccourcis globaux : sans effet sous une boîte de dialogue ouverte.
- Changement venu de l'extérieur (tâche cochée dans l'aperçu) : seule la partie modifiée est remplacée (`helpers/text_diff.ts`), hors de l'historique d'annulation. Le curseur ne bouge plus et Ctrl/Cmd+Z n'annule pas la coche.
- Barres de mise en forme et de tableau :
  - elles restent affichées tant que le focus est dans l'éditeur ou dans l'une d'elles ;
  - Alt+F10 y entre, les flèches s'y déplacent, Échap revient au texte.
- `BaseMenu` et `BasePopover` :
  - le focus revient au bouton après Échap ou un choix ;
  - flèches, Début et Fin dans le menu ;
  - fermeture quand le focus en sort ;
  - le focus entre dans le panneau à l'ouverture.

  Ce comportement repose sur `helpers/roving_focus.ts` et `composables/useRovingFocus.ts`.
- Le libellé accessible de l'éditeur, le libellé « Sans titre » et ceux du bouton copier suivent le changement de langue.
