# 2026-12-29 20:00 : blocs de code dans une liste imbriquée (#421)

Un bloc de code indenté de quatre caractères ou plus, normal dans une liste imbriquée, n'était pas reconnu : ses lignes `- [ ]` comptaient comme des tâches et ses lignes numérotées étaient renumérotées.

- **Indentation d'une clôture** : mesurée depuis le contenu de l'élément de liste qui la porte, comme CommonMark, tabulations comprises. À quatre caractères de plus, c'est du code indenté.
- **Fin du bloc** : le code d'un élément s'arrête avec cet élément, même sans clôture, comme dans l'aperçu.
- **Clôture sur la ligne d'un élément** (`` - ```js ``) : reconnue aussi ; l'élément garde sa place dans la numérotation.
- Concerne la palette de commandes, la numérotation automatique et le compte des tâches cochées des statistiques (serveur).

Fichiers créés : `shared/src/helpers/code_fences.ts` (`fenceRoles`, `fencedLines`, sortis de `task_checks.ts`) et son test. Fichier modifié : `web/src/helpers/ordered_list.ts`.
