# 2026-12-10 : import, corrections après relecture

Issue #74. Défauts relevés à la relecture de l'import Markdown/HTML, chacun avec son test.

## Corrigé

- **Blocage sur un titre** : un `# titre` suivi de milliers d'espaces figeait l'onglet (179 s mesurées). Le titre est lu par index, sans motif à retour arrière. `# Notes on C#` garde son `#`.
- **Images** : lecture en temps linéaire sur du texte hostile (`![![![…`, `<img <img …`, blocs de code jamais fermés). Les images écrites dans du code en ligne ne sont plus touchées ; un bloc de code non fermé va jusqu'à la fin.
- **`pinned: constructor`** dans un en-tête YAML donnait une fonction, ce qui annulait le lot et arrêtait l'import. Même défaut pour un fichier nommé `x.constructor`.
- **En-tête YAML** : commentaire ` # …` retiré en temps linéaire ; un échappement `\U` hors d'Unicode est gardé tel qu'écrit au lieu de lever une erreur.
- **Archives** : le plafond de 20 Mo par fichier ne s'applique plus aux `.zip` (500 Mo). L'archive est d'abord listée, puis ses notes décompressées par groupes (200 entrées ou 64 Mo), au lieu de tout décompresser en mémoire.
- **Accents de macOS** : les noms de dossiers décomposés (`e` + accent) sont recomposés ; « Café » rejoint le carnet « Café » existant au lieu d'en créer un second.
- **Dates** : seules les formes ISO 8601 sont lues, en UTC sans fuseau. `created: 5` ne devient plus mai 2001, et le résultat ne dépend plus du navigateur.
- **Conversion HTML** : un chargement raté du convertisseur n'est plus mémorisé, l'import suivant réessaie.
- **Rapport** : deux fichiers ignorés de même chemin (deux archives) s'affichent tous les deux.

## Fichiers

- `shared/src/helpers/front_matter_parse.ts`
- `web/src/helpers/import_text.ts` (`fencedSegments`, `oneLine`, `splitKeywords`, `imagePlaceholder`, `restoreImageMarkers`, `markdownListItem`), `import_files.ts` (`maxArchiveBytes`), `import_dates.ts` (`parseImportDate`), `import_archive.ts` (nouveau, `inflateWindows`), `import_plan.ts`, `notebook_tree.ts`
- `web/src/import/unzip.ts`, `importer.ts`, `html_note.ts`, `html_to_markdown.ts`
- `web/src/components/import/ImportReport.vue`
