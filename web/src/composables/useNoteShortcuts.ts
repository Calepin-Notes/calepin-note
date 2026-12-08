import { onBeforeUnmount, onMounted } from 'vue'
import { isTextEntryTarget, matchesShortcut } from '@/helpers/keyboard'
import { useNavigationStore } from '@/stores/navigation'
import { useNoteActions } from './useNoteActions'

/**
 * Note list shortcuts: Ctrl/Cmd+D duplicates the open note (SPEC §8.4).
 * Inside a text field the shortcut stays the field's own.
 */
export function useNoteShortcuts() {
  const navigation = useNavigationStore()
  const { duplicateNote } = useNoteActions()

  function onKeydown(event: KeyboardEvent) {
    if (!matchesShortcut(event, { key: 'd', mod: true }) || isTextEntryTarget(event.target)) return
    const id = navigation.openNoteId
    if (!id) return
    event.preventDefault()
    void duplicateNote(id)
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
