import { columnBounds, narrowColumnMax, type ColumnId } from '@/helpers/layout'
import { useWindowWidth } from '@/composables/useWindowWidth'
import { useLayoutStore } from '@/stores/layout'

/**
 * Widths of the columns beside the note as shown: the user's, held back in a
 * narrow window of the desktop app to keep room for the note (issue #339).
 */
export function useColumnWidths() {
  const layout = useLayoutStore()
  const windowWidth = useWindowWidth()

  /** Widest a column can be. */
  const maxWidth = (column: ColumnId) =>
    layout.isNarrow ? narrowColumnMax(column, windowWidth.value) : columnBounds[column].max
  const columnWidth = (column: ColumnId) => Math.min(layout.columns[column].width, maxWidth(column))

  return { maxWidth, columnWidth }
}
