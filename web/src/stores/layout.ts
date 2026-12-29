import { ref } from 'vue'
import { defineStore } from 'pinia'
import { isDesktop } from '@/api/server_url'
import { useStoredRef } from '@/composables/useStoredRef'
import { currentScreen, useNarrowWindow } from '@/composables/useScreen'
import { clampWidth, parseLayout, type ColumnId } from '@/helpers/layout'
import { parseFlag, parseIdList } from '@/helpers/preferences'

/**
 * Widths and collapsed state of the sidebar and the note list (SPEC §8.1),
 * and the sidebar sections folded by the user. Kept on the device.
 * Until the user changes them, a tablet starts with the sidebar folded.
 *
 * A narrow window of the desktop app (issue #339) shows one column beside the
 * note: the list, or the sidebar in its place. That choice is the window's
 * own: the columns of a wider window come back as the user left them.
 */
export const useLayoutStore = defineStore('layout', () => {
  const columns = useStoredRef('layout.columns', (raw) =>
    parseLayout(raw, isDesktop() ? 'desktop' : currentScreen())
  )

  function resize(column: ColumnId, width: number): void {
    columns.value[column].width = clampWidth(column, width)
  }

  const isNarrow = useNarrowWindow()
  /** Narrow window: the column beside the note, `null` for the note alone. */
  const besideNote = ref<ColumnId | null>('list')

  function isCollapsed(column: ColumnId): boolean {
    return isNarrow.value ? besideNote.value !== column : columns.value[column].collapsed
  }

  /** Unfolds a column; in a narrow window it takes the place of the other one. */
  function show(column: ColumnId): void {
    if (isNarrow.value) besideNote.value = column
    else columns.value[column].collapsed = false
  }

  /** Folds a column; in a narrow window the list comes back in place of the sidebar. */
  function hide(column: ColumnId): void {
    if (!isNarrow.value) columns.value[column].collapsed = true
    else if (besideNote.value === column) besideNote.value = column === 'sidebar' ? 'list' : null
  }

  function toggle(column: ColumnId): void {
    if (isCollapsed(column)) show(column)
    else hide(column)
  }

  const collapsedSections = useStoredRef('layout.collapsedSections', parseIdList)

  /** Phone: the open note's notebook, status and tags are unfolded (issue #55). */
  const noteDetailsOpen = useStoredRef('layout.noteDetails', (raw) => parseFlag(raw, false))

  function isSectionCollapsed(id: string): boolean {
    return collapsedSections.value.includes(id)
  }

  function toggleSection(id: string): void {
    collapsedSections.value = isSectionCollapsed(id)
      ? collapsedSections.value.filter((section) => section !== id)
      : [...collapsedSections.value, id]
  }

  return {
    columns,
    isNarrow,
    isCollapsed,
    resize,
    show,
    toggle,
    noteDetailsOpen,
    isSectionCollapsed,
    toggleSection,
  }
})
