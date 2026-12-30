# 2026-12-30 : rétablir un raccourci par défaut signale les conflits (#478)

**Problème** : dans Paramètres › Raccourcis, « Rétablir » ne vérifiait rien. Si la touche par défaut avait été donnée entre-temps à une autre commande, ou commençait sa séquence (Italique sur `Ctrl+B` puis `X`, puis Gras rétabli sur `Ctrl+B`), CodeMirror levait une erreur à chaque frappe et plus aucun raccourci de l'éditeur ne marchait.

## Comportement

- « Rétablir » refuse la touche déjà prise et nomme la commande qui l'utilise, sous la ligne concernée. Le message disparaît dès que cette commande libère la touche ; le raccourci personnalisé reste en place d'ici là.
- Des raccourcis déjà enregistrés dans cet état ne bloquent plus l'éditeur : la touche seule l'emporte et la séquence qu'elle commence est ignorée, comme pour les raccourcis de l'application. La séquence reste affichée dans les réglages, où elle peut être changée.
- « Tout rétablir » n'est pas concerné : les raccourcis par défaut ne se gênent pas entre eux (vérifié par un test). Les raccourcis restent propres à l'appareil, ils ne sont pas synchronisés.

## Fichiers

- `web/src/composables/useShortcutSettings.ts` : `resetProblem(command)`, qui compare les touches par défaut déclarées (`defaultsOf` de `useCommands.ts`) aux raccourcis changés par l'utilisateur.
- `web/src/helpers/shortcuts.ts` : `withoutShadowedSequences`, appliqué par `editorKeys` (`web/src/editor/editor_commands.ts`).
- `web/src/components/settings/ShortcutRow.vue` : message de refus ; texte `shortcuts.resetConflict` (en, fr).
- Tests : specs Vitest de ces fichiers, deux parcours dans `web/e2e/shortcuts.spec.ts`.
