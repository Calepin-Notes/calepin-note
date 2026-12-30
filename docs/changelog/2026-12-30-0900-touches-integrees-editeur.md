# 2026-12-30 : touches intégrées de l'éditeur personnalisables

Issue #32, troisième et dernière partie (SPEC §8.9).

- **Paramètres › Raccourcis**, groupe « Éditeur » : 28 commandes de CodeMirror s'ajoutent à la liste (annuler, rétablir, chercher, occurrences, curseurs multiples, lignes, retrait, commentaires, suggestions…). Elles se cherchent, se changent, se désactivent et se rétablissent comme les autres. Identifiants `codemirror.*`, gardés avec les autres raccourcis de l'appareil.
- Les touches affichées sont lues dans CodeMirror pour le système en cours (macOS, Windows, Linux) : elles suivent ses mises à jour. Une touche déjà prise par une commande de l'application ou de l'éditeur n'est pas affichée (Ctrl/Cmd+I est l'italique).
- **Conflits** : un raccourci déjà utilisé par une de ces commandes est refusé, avec son nom. Les touches qui déplacent le curseur ou effacent du texte (Ctrl+←, Ctrl+Retour arrière, ⌃A…) ne sont pas dans la liste et ne peuvent pas être données à une commande qui marche pendant la saisie.
- Les touches de fonction (F1 à F12) sont acceptées seules dans l'éditeur, et la touche qu'une commande a déjà n'est plus signalée comme un conflit.
- Un raccourci enregistré auparavant garde la priorité sur la touche intégrée. Une séquence qui commence par une touche intégrée (Ctrl+F puis X) retire cette touche, au lieu d'une erreur de CodeMirror.
- Quand « Annuler » ou « Rétablir » change de touche ou est désactivé, l'ancienne touche ne fait plus rien : sans cela, l'annulation du navigateur prenait le relais. Le menu contextuel du navigateur n'est pas touché.

Fichiers : `web/src/editor/built_in_keys.ts` (nouveau), `editor_commands.ts` (`editorKeys()`), `setup.ts`, `useCommands.ts`, `useEditorKeymap.ts`, `useShortcutSettings.ts`, `helpers/key_display.ts` (`keyPlatform`, `bindingFromCodeMirror`).
