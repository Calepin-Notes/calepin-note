# 2026-12-29 : des tests « temps linéaire » qui mesurent la croissance (#434)

Cinq fichiers de tests vérifiaient une durée (200 ms, ou 1 s pour la comparaison de deux textes) : sur une machine chargée, le temps donné aux autres programmes suffisait à les faire échouer.

- **Nouveau : `timeGrowth()`** (`shared/src/testing/time_growth.ts`, exporté par `@calepin/shared/testing`, pour les tests seulement) : combien de fois plus de temps prend une fonction sur une entrée seize fois plus grande. Environ 16 pour une fonction linéaire, 256 pour une fonction quadratique ; la limite, `linearGrowth`, est à 64.
- **Temps processeur** du fil d'exécution (`process.threadCpuUsage()`), pas l'heure : le temps pris par les autres programmes n'est pas compté. Le meilleur de cinq essais est gardé, et un temps sous la milliseconde compte pour une milliseconde.
- **Tests convertis** : `note_template`, `front_matter_parse` (`shared/`), `line_diff`, `import_images`, `import_text` (`web/`). Les textes répétés de `note_template` passent d'un million à 100 000 caractères : une version quadratique échoue en quelques secondes au lieu de bloquer le test.

Aucun changement dans l'application.
