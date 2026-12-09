import { defineStore } from 'pinia'
import { useStoredRef } from '@/composables/useStoredRef'
import { currentScreen } from '@/composables/useScreen'
import { clampWidth, parseLayout, type ColumnId } from '@/helpers/layout'

/**
 * Widths and collapsed state of the sidebar and the note list (SPEC §8.1).
 * Until the user changes them, a tablet starts with the sidebar folded.
 */
export const useLayoutStore = defineStore('layout', () => {
  const columns = useStoredRef('layout.columns', (raw) => parseLayout(raw, currentScreen()))

  function resize(column: ColumnId, width: number): void {
    columns.value[column].width = clampWidth(column, width)
  }

  function toggle(column: ColumnId): void {
    columns.value[column].collapsed = !columns.value[column].collapsed
  }

  return { columns, resize, toggle }
})
