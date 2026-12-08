import { onBeforeUnmount, onMounted } from 'vue'
import { matchesShortcut, type Shortcut } from '@/helpers/keyboard'
import { useEditorStore } from '@/stores/editor'
import { useNavigationStore } from '@/stores/navigation'

/**
 * Editor shortcuts that work everywhere, the editor included (SPEC §8.1,
 * §8.2): Ctrl/Cmd+E preview, Ctrl/Cmd+P side by side (instead of printing),
 * Ctrl/Cmd+Shift+D distraction-free mode, Ctrl/Cmd+J actions menu.
 */
export function useEditorShortcuts() {
  const editor = useEditorStore()
  const navigation = useNavigationStore()

  const bindings: { shortcut: Shortcut; needsNote: boolean; run: () => void }[] = [
    { shortcut: { key: 'e', mod: true }, needsNote: true, run: editor.togglePreview },
    { shortcut: { key: 'p', mod: true }, needsNote: true, run: editor.toggleSplit },
    { shortcut: { key: 'd', mod: true, shift: true }, needsNote: true, run: editor.toggleFocusMode },
    { shortcut: { key: 'j', mod: true }, needsNote: true, run: editor.requestActions },
  ]

  function onKeydown(event: KeyboardEvent) {
    // A modal dialog has the keyboard: nothing changes behind it.
    if (document.querySelector('dialog[open]')) return
    const binding = bindings.find(({ shortcut }) => matchesShortcut(event, shortcut))
    if (!binding || (binding.needsNote && !navigation.openNoteId)) return
    event.preventDefault()
    binding.run()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
