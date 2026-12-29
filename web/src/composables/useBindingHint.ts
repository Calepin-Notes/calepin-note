import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import type { CommandInfo } from '@/commands/types'
import { useShortcutsStore } from '@/stores/shortcuts'

/**
 * The keys a button's tooltip shows: the first binding in effect of the
 * command that does the same thing, the user's own if they changed it.
 */
export function useBindingHint(commands: MaybeRefOrGetter<readonly CommandInfo[]>) {
  const shortcuts = useShortcutsStore()
  const bindings = computed(
    () => new Map(toValue(commands).map((command) => [command.id, shortcuts.bindingsOf(command)[0]]))
  )
  return (id: string): string | undefined => bindings.value.get(id)
}
