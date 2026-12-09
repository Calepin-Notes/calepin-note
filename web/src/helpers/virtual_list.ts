/**
 * Layout of a virtualized list (SPEC §12: 5,000 notes): only the rows in
 * view are rendered, in the normal flow, between two spacers that stand in
 * for the rows above and below.
 */
export interface RenderedRow {
  start: number
  end: number
}

export interface ListPadding {
  top: number
  bottom: number
}

/** Space above the first rendered row and below the last one, in pixels. */
export function listPadding(rows: readonly RenderedRow[], totalSize: number): ListPadding {
  const first = rows.at(0)
  const last = rows.at(-1)
  if (!first || !last) return { top: 0, bottom: 0 }
  return { top: first.start, bottom: Math.max(0, totalSize - last.end) }
}

/**
 * Index of a note in the list, or `null` when it is not listed (yet): a
 * note just created shows once the live data has it.
 */
export function rowIndexOf(ids: readonly string[], id: string | null): number | null {
  if (id === null) return null
  const index = ids.indexOf(id)
  return index < 0 ? null : index
}

export interface ViewportRect {
  width: number
  height: number
}

/**
 * Size of the list's viewport: a scroller without layout yet (a hidden
 * column, a test DOM) reports 0×0, which would render no row at all; the
 * assumed size stands in until it has one.
 */
export function viewportRect(measured: ViewportRect, assumed: ViewportRect): ViewportRect {
  return measured.height > 0 ? measured : assumed
}
