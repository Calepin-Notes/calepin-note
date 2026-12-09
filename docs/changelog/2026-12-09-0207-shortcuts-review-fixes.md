# 2026-12-09

## Palette et raccourcis : corrections de la revue

Corrections des raccourcis clavier et de la palette de commandes (phase 6), pensées aussi pour les claviers AZERTY.

- **Nouveaux raccourcis par défaut** : note précédente Ctrl/Cmd+Alt+O, note suivante Ctrl/Cmd+Alt+P, barre latérale Ctrl/Cmd+Alt+B (au lieu de Ctrl/Cmd+[, ] et \, qui demandent AltGr en AZERTY et ne pouvaient donc pas être tapés). Des lettres, présentes partout ; O et P sont côte à côte en QWERTY comme en AZERTY (gauche : précédent, droite : suivant). Les flèches avec Ctrl/Cmd+Alt ont été écartées : sur macOS, Cmd+Option+flèches changent d'onglet, et sous GNOME, Ctrl+Alt+flèches changent de bureau, avant même que la page ne reçoive la touche. Aucun conflit avec les raccourcis de CodeMirror ni avec les autres commandes. Dans l'éditeur, Ctrl/Cmd+[ et ] retrouvent l'indentation de CodeMirror.
- **Modèles** : Ctrl/Cmd+Alt+T devient le premier raccourci de « Nouvelle note depuis un modèle » (celui affiché dans la palette) ; Ctrl/Cmd+T, gardé par les navigateurs pour un nouvel onglet, reste en second pour l'application de bureau.
- **Touches réservées** : copier, coller, couper, tout sélectionner, annuler, rétablir, rechercher, supprimer la ligne et commenter (CodeMirror), ouvrir ou fermer un onglet ou une fenêtre, quitter, et sur macOS les touches d'édition Ctrl (⌃A, ⌃E, ⌃K…) ne peuvent plus être données à une commande. L'enregistreur l'explique (nouveau message `shortcuts.problems.reserved`, fr et en) ; un raccourci personnalisé déjà enregistré sur l'une de ces touches est ignoré au profit des valeurs par défaut.
- **Rétablir sans conflit** : « Rétablir » est désactivé, avec un message qui nomme la commande concernée (`shortcuts.resetConflict`), quand une autre commande utilise désormais la touche par défaut ; le magasin refuse aussi cette restauration.
- **Dupliquer** : Ctrl/Cmd+D ne s'active plus sur une note de la corbeille (la touche était avalée sans effet).
- **Palette** : Ctrl/Cmd+K dans la palette ouverte la ferme, au lieu d'envoyer la touche au navigateur (barre d'adresse).
- **macOS** : Cmd+Option+N (touche morte `Dead` avec Option) déclenche bien Ctrl/Cmd+Alt+N ; la touche physique est lue avant de rejeter une touche morte.
- **Accessibilité** : après l'enregistrement ou l'annulation d'un raccourci, le focus revient sur le bouton « Changer ».

Fichiers : `web/src/commands/app_commands.ts`, `web/src/helpers/key_bindings.ts`, `web/src/helpers/shortcuts.ts` (`reservedChords`, `defaultsConflict`, problème `reserved`), `web/src/stores/shortcuts.ts` (`reset` vérifie les conflits), `web/src/composables/useShortcutSettings.ts` (`resetProblem`), `web/src/composables/useKeyboardShortcuts.ts`, `web/src/components/settings/ShortcutRow.vue`, `web/src/components/settings/ShortcutsSection.vue`, `web/src/editor/editor_commands.ts`, `web/src/locales/{fr,en}/shortcuts.json`, tests Vitest correspondants et `web/e2e/shortcuts.spec.ts`.
