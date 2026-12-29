export const columnIds = ['sidebar', 'list'] as const
export type ColumnId = (typeof columnIds)[number]

export interface ColumnState {
  width: number
  collapsed: boolean
}

export type LayoutState = Record<ColumnId, ColumnState>

/** Width bounds in pixels. */
export const columnBounds: Record<ColumnId, { min: number; max: number; initial: number }> = {
  sidebar: { min: 192, max: 400, initial: 240 },
  list: { min: 240, max: 560, initial: 320 },
}

/**
 * Whether the sidebar has room for the full logo (152 px wide at its size
 * there, 140 px at least by the brand brief; 162 px with its tile) next to
 * the account menu (44 px on a touch screen) and its own padding.
 */
export function sidebarFitsLogo(width: number, onTile = false): boolean {
  return width >= (onTile ? 222 : 212)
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
 * Screen classes (SPEC §8.1), on Tailwind's `md` (48rem) and `lg` (64rem)
 * breakpoints so that the markup and the scripts agree: a phone shows one
 * column at a time, a tablet three columns with the sidebar folded at first.
 */
export const screenQueries = {
  tablet: '(min-width: 48rem)',
  desktop: '(min-width: 64rem)',
} as const

/**
 * Windows of the desktop app (issue #339): on a computer a narrow window sits
 * beside another one, it is not a phone. Columns are side by side from 600px
 * (the desktop build moves Tailwind's `md` there, build/desktop_breakpoint.ts),
 * two at a time under 1000px, all three from there.
 */
export const desktopSideBySide = '37.5rem'
export const desktopWindowQueries = {
  sideBySide: `(min-width: ${desktopSideBySide})`,
  threeColumns: '(min-width: 62.5rem)',
} as const

/** Width kept for the note next to a column of a narrow desktop window. */
const NARROW_NOTE_WIDTH = 340

/** Widest a column can be in a narrow desktop window, never under its minimum. */
export function narrowColumnMax(column: ColumnId, windowWidth: number): number {
  return clampWidth(column, windowWidth - NARROW_NOTE_WIDTH)
}

/** A touch screen is the main pointer (phones, tablets). */
export const coarsePointerQuery = '(pointer: coarse)'

export type ScreenClass = 'phone' | 'tablet' | 'desktop'

export function screenClass(matches: { tablet: boolean; desktop: boolean }): ScreenClass {
  if (matches.desktop) return 'desktop'
  return matches.tablet ? 'tablet' : 'phone'
}

/**
 * Layout of a first visit, before the user folds or unfolds anything: a
 * tablet starts with its sidebar folded to leave room for the note.
 */
export function initialLayout(screen: ScreenClass): LayoutState {
  const layout = defaultLayout()
  layout.sidebar.collapsed = screen === 'tablet'
  return layout
}

/**
 * Reads a stored layout, falling back to defaults for anything invalid.
 * Nothing stored yet: the first-visit layout of the screen.
 */
export function parseLayout(raw: string | null, screen: ScreenClass = 'desktop'): LayoutState {
  if (raw === null) return initialLayout(screen)
  let value: unknown = null
  try {
    value = JSON.parse(raw ?? 'null')
  } catch {
    value = null
  }
  const record = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return { sidebar: parseColumn('sidebar', record.sidebar), list: parseColumn('list', record.list) }
}
