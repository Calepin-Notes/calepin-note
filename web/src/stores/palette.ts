import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useLibraryStore } from './library'

/**
 * Whether the command palette (Ctrl/Cmd+K, SPEC §8.5) is open, and the
 * text it opens with (a prefix such as `>` to list commands only).
 */
export const usePaletteStore = defineStore('palette', () => {
  const library = useLibraryStore()
  const open = ref(false)
  const initialQuery = ref('')

  function show(query = ''): void {
    initialQuery.value = query
    open.value = true
  }

  function close(): void {
    open.value = false
  }

  // Another account (or a sign-out): the palette never stays open for it.
  watch(
    () => library.userId,
    () => close()
  )

  return { open, initialQuery, show, close }
})
