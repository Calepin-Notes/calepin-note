import { onBeforeUnmount, onMounted } from 'vue'
import { isTextEntryTarget, matchesShortcut } from '@/helpers/keyboard'
import { useNavigationStore } from '@/stores/navigation'
import { useNoteActions } from './useNoteActions'

/**
 * Note list shortcuts: Ctrl/Cmd+D duplicates the open note (SPEC §8.4).
 * Inside a text field the shortcut stays the field's own; while a dialog is
 * open the note behind it is left alone.
 */
export function useNoteShortcuts() {
  const navigation = useNavigationStore()
  const { duplicateNote } = useNoteActions()

  function onKeydown(event: KeyboardEvent) {
    if (!matchesShortcut(event, { key: 'd', mod: true }) || isTextEntryTarget(event.target)) return
    if (isDialogOpen(event.target)) return
    const id = navigation.openNoteId
    if (!id) return
    event.preventDefault()
    void duplicateNote(id)
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}

/**
 * Whether a modal dialog is open or the key was pressed inside one. Reads the
 * live document, hence kept here rather than in a pure helper.
 */
function isDialogOpen(target: EventTarget | null): boolean {
  const insideDialog = target instanceof Element && target.closest('dialog') !== null
  return insideDialog || document.querySelector('dialog[open]') !== null
}
