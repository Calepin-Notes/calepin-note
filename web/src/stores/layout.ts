import { defineStore } from 'pinia'
import { useStoredRef } from '@/composables/useStoredRef'
import { currentScreen } from '@/composables/useScreen'
import { clampWidth, parseLayout, type ColumnId } from '@/helpers/layout'
import { parseIdList } from '@/helpers/preferences'

/**
 * Widths and collapsed state of the sidebar and the note list (SPEC §8.1),
 * and the sidebar sections folded by the user. Kept on the device.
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

  const collapsedSections = useStoredRef('layout.collapsedSections', parseIdList)

  function isSectionCollapsed(id: string): boolean {
    return collapsedSections.value.includes(id)
  }

  function toggleSection(id: string): void {
    collapsedSections.value = isSectionCollapsed(id)
      ? collapsedSections.value.filter((section) => section !== id)
      : [...collapsedSections.value, id]
  }

  return { columns, resize, toggle, isSectionCollapsed, toggleSection }
})
