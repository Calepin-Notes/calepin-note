# 2026-12-09

## Modèles : corrections après relecture

- **Modèle appliqué deux fois dans un espace de travail** : quand le chemin `notebook:` existe déjà sous la racine de l'espace (créé à la première application), la note va dans ce carnet au lieu du carnet affiché ; aucun carnet n'est dupliqué.
- **Carnets de même nom** : la résolution ne dépend plus de l'ordre de la liste. Dans un espace de travail, le chemin est cherché d'abord sous la racine de l'espace, puis parmi les carnets de l'espace, puis depuis le premier niveau. Sinon : premier niveau d'abord, puis le moins profond, puis la plus petite position (`findNotebookByPath`, nouveau helper `namedChildren`).
- **Tags avec `#`** : `tags: [#réunion]`, `- #idée` ou `tags: #réunion` donnent le tag sans le `#` (un seul `#` retiré, nouveau helper partagé `readTagScalar`). Un `#` suivi d'une espace reste un commentaire (`tags: # aucun`, `idée # depuis la boîte`) ; un tag entre guillemets est gardé tel quel (`"#hash"`, comme à l'export). Aide de syntaxe mise à jour (fr et en).
- **Listes `[a, "b, c"]`** : un élément entre guillemets précédé d'une espace garde sa virgule (`[Travail, "R&D, Ops"]` donne deux carnets, pas trois). Expression régulière toujours linéaire.
- **« Enregistrer comme modèle »** : une note dont le contenu commence par une ligne `---` est enregistrée derrière un en-tête vide (`---\n---\n`), pour que le modèle redonne exactement ce contenu (nouveau helper partagé `templateSourceFromNote`).
- **Éditeur de modèle** : la fenêtre attend l'enregistrement et ne se ferme qu'en cas de succès ; en cas d'échec elle reste ouverte avec les modifications et une alerte (nouvelle clé `templates.settings.saveFailed`, fr et en). Le bouton « Enregistrer » est désactivé pendant l'enregistrement. Le composant reçoit maintenant une prop `submit` (fonction asynchrone) au lieu de l'événement `save`.
- **Tests de bout en bout** : enregistrer une note comme modèle, modifier un modèle et supprimer un modèle, chacun vérifié après rechargement.

Fichiers : `shared/src/helpers/note_template.ts` (+ test), `web/src/helpers/notebook_tree.ts` (+ test), `web/src/helpers/template_notebook.ts` (+ test), `web/src/stores/templates.ts` (+ test), `web/src/components/templates/TemplateEditorDialog.vue` et `TemplatesSection.vue` (+ tests), `web/src/locales/{fr,en}/templates.json`, `web/e2e/templates.spec.ts`.
