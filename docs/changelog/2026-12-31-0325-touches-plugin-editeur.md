# 2026-12-31 : les touches d'un plugin ne bloquent plus les raccourcis de l'éditeur (#487)

**Problème** (application de bureau) : l'extension d'éditeur d'un plugin peut ajouter ses propres touches. CodeMirror lève une erreur à chaque frappe quand une touche est à la fois un raccourci et le début d'une séquence, et plus aucun raccourci de l'éditeur ne marchait. Le cas se produisait dans les deux sens :

- touche du plugin (Ctrl+Alt+H) qui commence une séquence de l'utilisateur (Ctrl+Alt+H puis X) ;
- séquence du plugin (Ctrl+B puis X) qui commence par une touche de l'éditeur.

## Comportement

- Le raccourci de l'utilisateur, changé ou par défaut, l'emporte sur la touche du plugin, même identique et quelle que soit la priorité demandée par le plugin. La touche du plugin revient dès que le conflit disparaît, sans recharger.
- Les touches de l'éditeur qui ne sont pas des raccourcis (Tab, Échap, Ctrl+←…) peuvent toujours être traitées par un plugin, mais pas commencer une séquence.
- Entre plugins, une touche seule l'emporte sur les séquences qu'elle commence. Une touche que CodeMirror ne sait pas lire est ignorée.
- Paramètres › Raccourcis avertit du conflit, à l'enregistrement et dans la liste, en nommant le plugin et sa touche. L'enregistrement reste possible.

## Technique

- `web/src/editor/plugin_keys.ts` (nouveau) : `guardedKeymap`, le `keymap` que les plugins reçoivent dans `api.codemirror.view` (`web/src/plugins/codemirror.ts`), retire de chaque état de l'éditeur les touches en conflit. L'éditeur déclare les siennes par `claimShortcuts`, `claimSharedKeys` et `appKeymap` ; `setup.spec.ts` échoue si l'une d'elles ne l'est pas.
- `web/src/helpers/key_display.ts` : `pluginBinding` lit une touche écrite par un plugin (`Ctrl-Alt-h x`, `Cmd-b`).
- `web/src/composables/useShortcutSettings.ts` : `pluginWarning` ; texte `shortcuts.pluginConflict` (en, fr).
- Guide des plugins mis à jour (`docs/plugins.md`, `docs/plugins.fr.md`).
- Tests : specs Vitest de ces fichiers, deux parcours dans `web/e2e/desktop_plugin_keys.spec.ts`.
