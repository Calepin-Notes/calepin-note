# 2026-12-10 : script d'export Apple Notes, corrections après relecture

Issue #75. Les appels à l'app Notes et au disque ne sont toujours pas exécutables hors d'un Mac : seules les fonctions pures sont testées.

## Corrigé

- **Écritures vérifiées** : une écriture refusée (disque plein, accès au dossier refusé, nom invalide) fait passer la note dans les échecs au lieu de la compter comme exportée. Les images non enregistrées sont comptées à part ; un dossier qui ne peut pas être créé est listé.
- **Dates du fichier** : posées en dernier, sans jamais faire échouer une note déjà écrite.
- **Noms longs** : coupés à 200 octets UTF-8 sans casser un caractère (titres en chinois ou japonais, emoji).
- **Dossiers en collision** : deux dossiers frères dont les noms deviennent identiques une fois nettoyés (« A/B » et « A:B »), ou qui ne diffèrent que par la casse, reçoivent ` (2)`, ` (3)`… Même règle pour deux comptes de même nom. Leurs notes ne s'écrasent plus.
- **Corbeille** : reconnue dans onze langues de plus (orthographes non vérifiées sur un Mac). Pour les autres, `--skip "<nom>"`.
- **Échappement** : l'apostrophe est échappée dans le HTML produit.

## Fichiers

- `scripts/export-apple-notes.js` (`truncateBytes`, `outputDirectories`, `writeImages`, `ensureWritten`)
- `scripts/export-apple-notes.test.mjs` (7 tests ajoutés)
- `docs/export-apple-notes.md`
