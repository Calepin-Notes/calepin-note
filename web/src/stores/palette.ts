import { ref } from 'vue'
import { defineStore } from 'pinia'

/**
 * Whether the command palette (Ctrl/Cmd+K, SPEC §8.5) is open, and the
 * text it opens with (a prefix such as `>` to list commands only).
 */
export const usePaletteStore = defineStore('palette', () => {
  const open = ref(false)
  const initialQuery = ref('')

  function show(query = ''): void {
    initialQuery.value = query
    open.value = true
  }

  function close(): void {
    open.value = false
  }

  return { open, initialQuery, show, close }
})
