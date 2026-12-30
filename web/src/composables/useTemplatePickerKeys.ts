import { computed } from 'vue'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useCommands } from './useCommands'
import { useKeyNames } from './useKeyNames'

/**
 * Keys opening the template picker, as the texts of the settings tell them:
 * all the bindings in effect (browsers keep Ctrl/Cmd+T for themselves, the
 * second one works there), empty when the user disabled them.
 */
export function useTemplatePickerKeys() {
  const shortcuts = useShortcutsStore()
  const { all } = useCommands()
  const { listed } = useKeyNames()
  return computed(() => {
    const command = all.value.find(({ id }) => id === 'template.new')
    return command ? listed(shortcuts.bindingsOf(command)) : ''
  })
}
