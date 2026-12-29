/**
 * Keyboard of a tree view (WAI-ARIA tree pattern): which action a key
 * calls for on the focused row. Pure: the rows are what is on screen, in
 * order (collapsed branches hide their children).
 */
export interface TreeRow {
  id: string
  /** Name the type-ahead looks for. */
  name: string
  /** 1 at the top level. */
  level: number
  /** `null`: a leaf, which can neither expand nor collapse. */
  expanded: boolean | null
}

/**
 * Rows of a tree as the keyboard reads them from its `[role="treeitem"]`
 * elements (the page holds the visible rows only): `data-tree-id`,
 * `data-tree-name`, `aria-level` (1 when missing) and `aria-expanded` (none: a leaf).
 */
export function readTreeRows(elements: readonly HTMLElement[]): TreeRow[] {
  return elements.map((element) => {
    const expanded = element.getAttribute('aria-expanded')
    return {
      id: element.dataset.treeId ?? '',
      name: element.dataset.treeName ?? '',
      level: Number(element.getAttribute('aria-level') ?? 1),
      expanded: expanded === null ? null : expanded === 'true',
    }
  })
}

/** The key pressed, with its modifiers. */
export interface TreeKey {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  shiftKey?: boolean
}

export type TreeKeyAction =
  | { kind: 'focus'; index: number }
  | { kind: 'expand' | 'collapse' | 'select' | 'menu'; id: string }
  | { kind: 'expandAll'; ids: string[] }
  | { kind: 'move'; id: string; direction: -1 | 1 }

type PlainKeyRule = (rows: readonly TreeRow[], index: number, row: TreeRow) => TreeKeyAction | null

const focusAt = (rows: readonly TreeRow[], index: number): TreeKeyAction | null =>
  index >= 0 && index < rows.length ? { kind: 'focus', index } : null

/** Right: expands a closed row, else goes to its first child. */
const right: PlainKeyRule = (rows, index, row) => {
  if (row.expanded === false) return { kind: 'expand', id: row.id }
  return row.expanded ? focusAt(rows, index + 1) : null
}

/** Left: collapses an open row, else goes to its parent. */
const left: PlainKeyRule = (rows, index, row) => {
  if (row.expanded) return { kind: 'collapse', id: row.id }
  const parent = rows.slice(0, index).findLastIndex((other) => other.level < row.level)
  return focusAt(rows, parent)
}

/** The rows of the same parent as the one at `index`, itself included. */
function siblingsOf(rows: readonly TreeRow[], index: number, row: TreeRow): TreeRow[] {
  const isAbove = (other: TreeRow) => other.level < row.level
  const start = rows.slice(0, index).findLastIndex(isAbove) + 1
  const length = rows.slice(start).findIndex(isAbove)
  return rows
    .slice(start, length < 0 ? undefined : start + length)
    .filter((other) => other.level === row.level)
}

/** Asterisk: expands every closed row of the same parent. */
const asterisk: PlainKeyRule = (rows, index, row) => {
  const closed = siblingsOf(rows, index, row).filter((other) => other.expanded === false)
  return closed.length > 0 ? { kind: 'expandAll', ids: closed.map(({ id }) => id) } : null
}

const plainKeys: Record<string, PlainKeyRule> = {
  ArrowDown: (rows, index) => focusAt(rows, index + 1),
  ArrowUp: (rows, index) => focusAt(rows, index - 1),
  Home: (rows) => focusAt(rows, 0),
  End: (rows) => focusAt(rows, rows.length - 1),
  ArrowRight: right,
  ArrowLeft: left,
  '*': asterisk,
  Enter: (_rows, _index, row) => ({ kind: 'select', id: row.id }),
  ' ': (_rows, _index, row) => ({ kind: 'select', id: row.id }),
  ContextMenu: (_rows, _index, row) => ({ kind: 'menu', id: row.id }),
}

const altSteps: Record<string, -1 | 1> = { ArrowUp: -1, ArrowDown: 1 }

/**
 * Action for a key on the row at `index`: arrows move between visible
 * rows (no wrapping), Right and Left expand, collapse or go to the child or
 * the parent, `*` expands the row and its siblings, Home and End jump to
 * the ends, Enter and Space select,
 * Shift+F10 or the menu key open the row's menu, Alt+Up and Alt+Down move
 * the row among its siblings. `null` when the key does nothing here.
 */
export function treeKeyAction(rows: readonly TreeRow[], index: number, key: TreeKey): TreeKeyAction | null {
  const row = rows[index]
  if (!row || key.ctrlKey || key.metaKey) return null
  if (key.altKey) {
    const direction = key.shiftKey ? undefined : altSteps[key.key]
    return direction ? { kind: 'move', id: row.id, direction } : null
  }
  // Most keyboards type the asterisk with Shift.
  if (key.shiftKey && key.key !== '*') return key.key === 'F10' ? { kind: 'menu', id: row.id } : null
  return plainKeys[key.key]?.(rows, index, row) ?? null
}
