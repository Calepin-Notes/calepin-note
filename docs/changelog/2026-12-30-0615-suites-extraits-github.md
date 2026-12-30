# 2026-12-30 : suites des extraits GitHub (issue #122)

## Ce qui change à l'écran

- Un lien vers un fichier binaire (image, archive, PDF…) affiche « Fichier binaire : pas de lignes à afficher » au lieu de caractères illisibles. Le lien reste cliquable.
- Pendant la frappe de `#L10-L20`, l'aperçu n'interroge plus GitHub pour `#L1`, `#L10` et `#L10-L2`, qui sont aussi des liens valides : il attend que l'adresse ne bouge plus (0,8 s). Un extrait déjà en cache s'affiche tout de suite, et l'ouverture d'une note n'attend pas.

## Cache de l'appareil

- Les 200 extraits gardés sont désormais les derniers **affichés**, et non les derniers téléchargés : un extrait d'un commit, jamais retéléchargé, ne disparaît plus alors qu'on le consulte souvent.
- La date de dernier affichage (`used_at`) est écrite au plus une fois par heure et par extrait.
- Base locale en version 11 : index `used_at` à la place de `fetched_at`. À la mise à jour, les extraits existants reçoivent leur date de téléchargement comme dernier affichage, et le texte illisible de fichiers binaires déjà en cache est supprimé.

## Non pris en charge

Les dépôts GitHub privés restent hors du périmètre (décision du propriétaire) : aucun jeton GitHub n'est demandé ni stocké, et le message « dépôts publics uniquement » reste affiché.

## Fichiers

- Créé : `web/src/composables/snippet_requests.ts` (attente pendant la frappe).
- Modifiés : `web/src/db/database.ts`, `web/src/db/github_snippets.ts`, `web/src/helpers/github_snippets.ts`, `web/src/markdown/github_snippets.ts`, `web/src/composables/usePreviewHtml.ts`, `web/src/components/preview/NotePreview.vue`, `web/src/components/editor/NoteBody.vue`.
