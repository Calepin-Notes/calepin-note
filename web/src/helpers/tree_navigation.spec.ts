import { expect, test } from 'vitest'
import { readTreeRows, treeKeyAction, type TreeRow } from './tree_navigation'

/**
 * Work (open)
 *   Projects (closed)
 *   Notes (leaf)
 * Home (leaf)
 */
const rows: TreeRow[] = [
  { id: 'work', level: 1, expanded: true },
  { id: 'projects', level: 2, expanded: false },
  { id: 'notes', level: 2, expanded: null },
  { id: 'home', level: 1, expanded: null },
]

test('down and up move to the next and previous visible row', () => {
  expect(treeKeyAction(rows, 1, { key: 'ArrowDown' })).toEqual({ kind: 'focus', index: 2 })
  expect(treeKeyAction(rows, 1, { key: 'ArrowUp' })).toEqual({ kind: 'focus', index: 0 })
})

test('down and up stop at the ends without wrapping', () => {
  expect(treeKeyAction(rows, 3, { key: 'ArrowDown' })).toBeNull()
  expect(treeKeyAction(rows, 0, { key: 'ArrowUp' })).toBeNull()
})

test('home and end jump to the first and last rows', () => {
  expect(treeKeyAction(rows, 2, { key: 'Home' })).toEqual({ kind: 'focus', index: 0 })
  expect(treeKeyAction(rows, 0, { key: 'End' })).toEqual({ kind: 'focus', index: 3 })
})

test('right expands a closed row', () => {
  expect(treeKeyAction(rows, 1, { key: 'ArrowRight' })).toEqual({ kind: 'expand', id: 'projects' })
})

test('right on an open row goes to its first child', () => {
  expect(treeKeyAction(rows, 0, { key: 'ArrowRight' })).toEqual({ kind: 'focus', index: 1 })
})

test('right on a leaf does nothing', () => {
  expect(treeKeyAction(rows, 2, { key: 'ArrowRight' })).toBeNull()
})

test('left collapses an open row', () => {
  expect(treeKeyAction(rows, 0, { key: 'ArrowLeft' })).toEqual({ kind: 'collapse', id: 'work' })
})

test('left on a child goes to its parent', () => {
  expect(treeKeyAction(rows, 2, { key: 'ArrowLeft' })).toEqual({ kind: 'focus', index: 0 })
  expect(treeKeyAction(rows, 1, { key: 'ArrowLeft' })).toEqual({ kind: 'focus', index: 0 })
})

test('left on a top-level leaf does nothing', () => {
  expect(treeKeyAction(rows, 3, { key: 'ArrowLeft' })).toBeNull()
})

test('enter and space select the row', () => {
  expect(treeKeyAction(rows, 3, { key: 'Enter' })).toEqual({ kind: 'select', id: 'home' })
  expect(treeKeyAction(rows, 3, { key: ' ' })).toEqual({ kind: 'select', id: 'home' })
})

test('shift+F10 and the menu key open the row menu', () => {
  expect(treeKeyAction(rows, 1, { key: 'F10', shiftKey: true })).toEqual({ kind: 'menu', id: 'projects' })
  expect(treeKeyAction(rows, 1, { key: 'ContextMenu' })).toEqual({ kind: 'menu', id: 'projects' })
})

test('alt+up and alt+down move the row among its siblings', () => {
  expect(treeKeyAction(rows, 2, { key: 'ArrowUp', altKey: true })).toEqual({
    kind: 'move',
    id: 'notes',
    direction: -1,
  })
  expect(treeKeyAction(rows, 2, { key: 'ArrowDown', altKey: true })).toEqual({
    kind: 'move',
    id: 'notes',
    direction: 1,
  })
})

test('ignores keys with ctrl or meta, other alt keys and unknown keys', () => {
  expect(treeKeyAction(rows, 1, { key: 'ArrowDown', ctrlKey: true })).toBeNull()
  expect(treeKeyAction(rows, 1, { key: 'ArrowDown', metaKey: true })).toBeNull()
  expect(treeKeyAction(rows, 1, { key: 'ArrowLeft', altKey: true })).toBeNull()
  expect(treeKeyAction(rows, 1, { key: 'ArrowUp', altKey: true, shiftKey: true })).toBeNull()
  expect(treeKeyAction(rows, 1, { key: 'ArrowDown', shiftKey: true })).toBeNull()
  expect(treeKeyAction(rows, 1, { key: 'a' })).toBeNull()
})

test('does nothing without a row at the index', () => {
  expect(treeKeyAction([], 0, { key: 'ArrowDown' })).toBeNull()
  expect(treeKeyAction(rows, -1, { key: 'Enter' })).toBeNull()
})

/** A tree item element as the sidebar renders it. */
function treeItem(attributes: Record<string, string>): HTMLElement {
  const element = document.createElement('li')
  element.setAttribute('role', 'treeitem')
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  return element
}

test('reads the rows from the tree items: id, level and expanded state', () => {
  const elements = [
    treeItem({ 'data-tree-id': 'work', 'aria-level': '1', 'aria-expanded': 'true' }),
    treeItem({ 'data-tree-id': 'projects', 'aria-level': '2', 'aria-expanded': 'false' }),
    treeItem({ 'data-tree-id': 'notes', 'aria-level': '2' }),
  ]

  expect(readTreeRows(elements)).toEqual([
    { id: 'work', level: 1, expanded: true },
    { id: 'projects', level: 2, expanded: false },
    { id: 'notes', level: 2, expanded: null },
  ])
})

test('reads a row without id nor level as an empty id at the top level', () => {
  expect(readTreeRows([treeItem({})])).toEqual([{ id: '', level: 1, expanded: null }])
  expect(readTreeRows([])).toEqual([])
})
