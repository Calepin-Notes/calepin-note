# 2026-12-08 — Phase 3 : éditeur et rendu

La zone de texte provisoire laisse place à CodeMirror 6 et à un aperçu Markdown complet. Tout reste local : aucune route serveur ajoutée, le contenu s'enregistre dans Dexie à chaque pause de frappe (comme en phase 2).

## Éditeur (`web/src/editor/`, `composables/useCodeMirror.ts`)

- Markdown GitHub (tableaux, tâches, barré, notes de bas de page, indices `~x~`, exposants `^x^`), coloration des blocs de code dans l'éditeur, correcteur orthographique du navigateur.
- Trois modes : éditeur seul, aperçu seul (Ctrl/Cmd+E), côte à côte (Ctrl/Cmd+P, l'aperçu suit le défilement de l'éditeur). Ctrl/Cmd+P n'est intercepté que lorsqu'une note est ouverte.
- Barre flottante à la sélection : gras, italique, code, lien, surlignage (`<mark>`), titres 1 à 3, listes, tâches, alerte.
- Commandes « / » sur une ligne vide : titres, listes, tâche, bloc de code, citation, séparateur, image (syntaxe seule ; l'envoi d'images arrive en phase 9), alertes, lien vers une note.
- Ctrl/Cmd+B, Ctrl/Cmd+I ; coller une URL sur une sélection crée un lien.
- Autocomplétion : langage après trois accents graves (dont `mermaid`), emoji après « : » et deux caractères, alertes `[!NOTE]`… colorées dans l'éditeur.
- Liens « [[ » : recherche floue avec aperçu de la note, `Titre#titre` pour viser un titre, `Titre:12-20` pour une plage de lignes ; une note absente est créée dans le carnet courant, liée puis ouverte. Format : `calepin://note/<id>[#L12 | #L12-L20 | #slug]`.
- Listes : Tab et Maj+Tab indentent, la numérotation se met à jour seule, les tâches cochées sont barrées.
- Barre des tableaux (curseur dans un tableau) : aligner, ajouter, supprimer et déplacer lignes et colonnes, remettre en forme.
- Retour à la ligne : tout sauf le tableau ou le bloc de code sous le curseur (par défaut), toutes les lignes, prose seule.
- Curseurs multiples, sélection rectangulaire (Alt + glisser), commandes de lignes : dupliquer (Maj+Alt+↑/↓), déplacer (Alt+↑/↓), joindre (Ctrl/Cmd+Alt+J), trier (Ctrl/Cmd+Alt+S), changer la casse (Ctrl/Cmd+Alt+U), toutes les occurrences (Ctrl/Cmd+Maj+L, Ctrl/Cmd+D), commenter (Ctrl/Cmd+/).
- Options d'affichage mémorisées par compte : numéros de ligne, largeur de lecture (étroite, moyenne, pleine), retour à la ligne.

## Aperçu (`web/src/markdown/`, `components/preview/`)

- Rendu markdown-it, nettoyé par DOMPurify (schéma `calepin://` autorisé, liens externes en `target="_blank" rel="noopener noreferrer"`), commentaires HTML masqués, ancres sur les titres.
- Blocs de code colorés par Shiki (chargé à la demande, plus de 100 langages), numéros de ligne, en-tête avec nom de fichier (```` ```ts:app.ts ```` ou `title="…"`), bouton copier.
- Diagrammes Mermaid (chargés à la demande, niveau de sécurité strict, SVG nettoyé) avec zoom, déplacement et plein écran.
- Formules KaTeX en ligne et en bloc, numérotation par `\tag{}`.
- Pastille de couleur pour une valeur hex, `rgb()` ou `hsl()` entre accents graves.
- Alertes GitHub colorées et traduites, tâches cochables depuis l'aperçu (sauf dans la corbeille).
- Recherche dans l'aperçu (Ctrl/Cmd+F), y compris dans les blocs de code, insensible aux accents.

## Interface

- En-tête de note : note précédente et suivante (historique des notes ouvertes), modes, options d'affichage, mode sans distraction (Ctrl/Cmd+Maj+D, masque la barre latérale et la liste), menu d'actions (Ctrl/Cmd+J) regroupant épingler, dupliquer, corbeille, restaurer, supprimer définitivement.
- Nouveaux composants de base, présents dans `/design-system` : `BaseToggle`, `BasePopover` ; `BaseMenu` peut s'ouvrir par programme.
- `BaseTextField` ne déborde plus de son conteneur (la barre d'actions en lot tenait mal dans une liste étroite).
- Libellés en français et en anglais (`locales/{fr,en}/editor.json`).

## Dépendances (`web/`)

CodeMirror 6 (`@codemirror/*`, `@lezer/*`), markdown-it et ses extensions `@mdit/plugin-*`, KaTeX, Shiki, Mermaid, DOMPurify, gemoji, lucide ; jsdom pour les tests qui passent par DOMPurify.

## Reporté (prévu dans d'autres phases)

Images collées ou déposées et visionneuse (phase 9), titre des URL collées et extraits GitHub (phase 10), révisions (phase 4), palette et plan (phase 6), barre mobile (phase 8).
