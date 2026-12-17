# 2026-12-18

## Application de bureau : documentation des plugins et deux exemples (#212, phase 15)

Dernière tranche de la phase 15 (SPEC §8.10, §11.15) : l'API des plugins est documentée, typée pour les auteurs, et deux plugins d'exemple sont fournis.

- **Guide** : `docs/plugins.md` (français) et `docs/plugins.en.md` (anglais), écrits pour un auteur de plugin. Il couvre :
  - l'avertissement de sécurité ;
  - l'installation, l'empreinte et les états affichés dans Réglages › Plugins ;
  - le manifeste ;
  - `activate(api)` et chaque partie de l'API, avec un exemple ;
  - les erreurs et les limites ;
  - les types et la mise au point ;
  - les deux exemples.
- **Types pour les auteurs** : `examples/plugins/calepin-plugin.d.ts` décrit ce que chaque fonction de l'API accepte (`CommandInput`, `HeaderButtonInput`…), alors que l'application prend `unknown` et vérifie à l'exécution. Il s'utilise en JavaScript avec JSDoc et `// @ts-check`, ou en TypeScript. Le test `web/src/plugins/author_types.spec.ts` échoue dès que ces types et l'API de l'application divergent.
- **Surligneur** (`examples/plugins/highlight/`) :
  - `==texte==` devient `<mark>` dans l'aperçu, la présentation et l'export (règle Markdown, contenu analysé comme du Markdown) ;
  - la même syntaxe est colorée dans l'éditeur (extension CodeMirror, `styles.css`) ;
  - Cmd/Ctrl+Maj+H surligne la sélection ou retire le surlignage.
- **Statistiques** (`examples/plugins/note-stats/`) :
  - un bouton d'en-tête donne mots, caractères et temps de lecture ;
  - une action de menu les copie ;
  - une commande donne les mêmes chiffres pour le texte en cours ;
  - des extraits (date, heure, séparateur, case à cocher) s'insèrent au curseur depuis la palette ou une section de la barre latérale ;
  - les textes sont en français et en anglais.
- Les deux exemples réunis utilisent toute l'API.

Vérifications :
- Vitest : `web/src/plugins/examples/` exécute les deux exemples contre la vraie API et le store des plugins (rendu Markdown, décoration de l'éditeur, commandes, avis, extraits, presse-papiers).
- Typecheck : `web/tsconfig.examples.json` vérifie le JavaScript des exemples contre le `.d.ts`, dans `pnpm typecheck`.
- Rust : `the_example_plugins_are_valid` (`desktop/src-tauri/src/plugins.rs`) passe les deux manifestes au vrai validateur.

Autres fichiers : `examples/plugins/README.md`. `previewTestLabels` dans `web/src/markdown/test_labels.ts` et `activateExample` dans `web/src/test/plugins.ts` sont des aides de test.

Pas de test Playwright : fonctionnalité réservée à l'application de bureau.
