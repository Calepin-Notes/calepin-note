import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { editorKeyBindings } from '@/editor/editor_commands'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useCommands } from './useCommands'

/**
 * CodeMirror key bindings of the editor (SPEC §8.9): the user's bindings
 * of the editor commands, after the app-wide ones that win over them.
 */
export function useEditorKeymap() {
  const { locale } = useI18n()
  const shortcuts = useShortcutsStore()
  const { app, bound } = useCommands()

  return computed(() =>
    editorKeyBindings({
      bindingsOf: shortcuts.bindingsOf,
      locale: () => locale.value,
      appBindings: bound(app.filter((command) => command.context === 'app')).flatMap(
        (command) => command.bindings
      ),
    })
  )
}
