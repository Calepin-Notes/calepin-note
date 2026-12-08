export const columnIds = ['sidebar', 'list'] as const
export type ColumnId = (typeof columnIds)[number]

export interface ColumnState {
  width: number
  collapsed: boolean
}

export type LayoutState = Record<ColumnId, ColumnState>

/** Width bounds in pixels. */
export const columnBounds: Record<ColumnId, { min: number; max: number; initial: number }> = {
  sidebar: { min: 192, max: 400, initial: 256 },
  list: { min: 240, max: 560, initial: 320 },
}

export function defaultLayout(): LayoutState {
  return {
    sidebar: { width: columnBounds.sidebar.initial, collapsed: false },
    list: { width: columnBounds.list.initial, collapsed: false },
  }
}

export function clampWidth(column: ColumnId, width: number): number {
  const { min, max } = columnBounds[column]
  return Math.round(Math.min(max, Math.max(min, width)))
}

function parseColumn(column: ColumnId, value: unknown): ColumnState {
  const candidate = (typeof value === 'object' && value !== null ? value : {}) as Partial<ColumnState>
  return {
    width: clampWidth(
      column,
      typeof candidate.width === 'number' ? candidate.width : columnBounds[column].initial
    ),
    collapsed: candidate.collapsed === true,
  }
}

/**
 * Reads a stored layout, falling back to defaults for anything invalid.
 */
export function parseLayout(raw: string | null): LayoutState {
  let value: unknown = null
  try {
    value = JSON.parse(raw ?? 'null')
  } catch {
    value = null
  }
  const record = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return { sidebar: parseColumn('sidebar', record.sidebar), list: parseColumn('list', record.list) }
}
