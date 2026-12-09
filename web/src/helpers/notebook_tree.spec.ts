import { expect, test } from 'vitest'
import type { Notebook } from '@calepin/shared'
import { buildNotebook } from './entities'
import {
  buildTree,
  canMoveNotebook,
  descendantIds,
  dropZone,
  findNotebookByPath,
  namedChildren,
  nextChildPosition,
  notebookOptions,
  notebookPath,
  notebookPathLabel,
  notebookPathLabels,
  planNotebookDrop,
  positionBetween,
  subtreeHasDefault,
} from './notebook_tree'

function notebook(id: string, parentId: string | null, position: number, name = id): Notebook {
  return buildNotebook({ userId: 'u', id, now: '2026-01-01T00:00:00.000Z' }, { name, parentId, position })
}

const notebooks = [
  notebook('work', null, 2),
  notebook('home', null, 1),
  notebook('projects', 'work', 1),
  notebook('calepin', 'projects', 1),
  notebook('orphan', 'missing', 3),
]

test('builds a sorted nested tree with depths, orphans at the root', () => {
  const tree = buildTree(notebooks)
  expect(tree.map((node) => node.notebook.id)).toEqual(['home', 'work', 'orphan'])
  const calepin = tree[1]?.children[0]?.children[0]
  expect(calepin?.notebook.id).toBe('calepin')
  expect(calepin?.depth).toBe(2)
})

test('builds a subtree for a workspace', () => {
  const tree = buildTree(notebooks, 'projects')
  expect(tree).toHaveLength(1)
  expect(tree[0]?.children[0]?.notebook.id).toBe('calepin')
})

test('collects descendants', () => {
  expect([...descendantIds(notebooks, 'work')].sort()).toEqual(['calepin', 'projects', 'work'])
})

test('stops on a parent cycle instead of recursing forever', () => {
  const cycle = [notebook('a', 'b', 1), notebook('b', 'a', 1)]

  expect([...descendantIds(cycle, 'a')].sort()).toEqual(['a', 'b'])
  expect(buildTree(cycle, 'a')[0]?.children[0]?.children).toEqual([])
})

test('tells whether a subtree holds the default notebook', () => {
  const withDefault = notebooks.map((item) => (item.id === 'projects' ? { ...item, is_default: true } : item))

  expect(subtreeHasDefault(withDefault, 'work')).toBe(true)
  expect(subtreeHasDefault(withDefault, 'projects')).toBe(true)
  expect(subtreeHasDefault(withDefault, 'calepin')).toBe(false)
  expect(subtreeHasDefault(withDefault, 'home')).toBe(false)
})

test('returns the path from the root', () => {
  expect(notebookPath(notebooks, 'calepin').map((n) => n.id)).toEqual(['work', 'projects', 'calepin'])
})

test('labels the path', () => {
  expect(notebookPathLabel(notebooks, 'calepin')).toBe('work / projects / calepin')
  expect(notebookPathLabel(notebooks, 'missing')).toBe('')
})

test('forbids moving a notebook into itself or a descendant', () => {
  expect(canMoveNotebook(notebooks, 'work', 'calepin')).toBe(false)
  expect(canMoveNotebook(notebooks, 'work', 'work')).toBe(false)
  expect(canMoveNotebook(notebooks, 'calepin', 'home')).toBe(true)
  expect(canMoveNotebook(notebooks, 'calepin', null)).toBe(true)
  expect(canMoveNotebook(notebooks, 'calepin', 'deleted')).toBe(false)
})

test('computes positions between neighbours', () => {
  expect(positionBetween(null, null)).toBe(1)
  expect(positionBetween(1, 2)).toBe(1.5)
  expect(positionBetween(null, 1)).toBe(0)
  expect(positionBetween(4, null)).toBe(5)
  expect(nextChildPosition(notebooks, null)).toBe(3)
  expect(nextChildPosition(notebooks, 'calepin')).toBe(1)
})

test('maps the pointer offset to a drop zone', () => {
  expect(dropZone(2, 40)).toBe('before')
  expect(dropZone(20, 40)).toBe('inside')
  expect(dropZone(38, 40)).toBe('after')
})

test('plans drops before, after and inside a notebook', () => {
  expect(planNotebookDrop(notebooks, 'calepin', { id: 'home', zone: 'before' })).toEqual({
    parentId: null,
    position: 0,
  })
  expect(planNotebookDrop(notebooks, 'calepin', { id: 'home', zone: 'after' })).toEqual({
    parentId: null,
    position: 1.5,
  })
  expect(planNotebookDrop(notebooks, 'calepin', { id: 'home', zone: 'inside' })).toEqual({
    parentId: 'home',
    position: 1,
  })
})

test('refuses a drop into itself or a descendant', () => {
  expect(planNotebookDrop(notebooks, 'work', { id: 'calepin', zone: 'inside' })).toBeNull()
  expect(planNotebookDrop(notebooks, 'work', { id: 'work', zone: 'after' })).toBeNull()
  expect(planNotebookDrop(notebooks, 'work', { id: 'unknown', zone: 'after' })).toBeNull()
})

test('lists notebooks as path-labelled options in tree order', () => {
  expect(notebookOptions(notebooks).map((o) => o.label)).toEqual([
    'home',
    'work',
    'work / projects',
    'work / projects / calepin',
    'orphan',
  ])
  expect(notebookOptions(notebooks, 'projects').map((o) => o.value)).toEqual(['home', 'work', 'orphan'])
})

test('labels every path in one pass, orphans by their name, cycles without looping', () => {
  const labels = notebookPathLabels([...notebooks, notebook('a', 'b', 1), notebook('b', 'a', 1)])

  expect(labels.get('calepin')).toBe('work / projects / calepin')
  expect(labels.get('orphan')).toBe('orphan')
  expect(labels.get('a')).toBe('b / a')
})

test('renumbers the siblings when two neighbours are too close to split', () => {
  const crowded = [notebook('x', null, 1), notebook('y', null, 1 + 1e-9), notebook('z', null, 3)]

  const placement = planNotebookDrop(crowded, 'z', { id: 'x', zone: 'after' })

  expect(placement).toEqual({
    parentId: null,
    position: 2,
    renumbered: [
      { id: 'x', position: 1 },
      { id: 'y', position: 3 },
    ],
  })
})

test('finds a notebook by its path of names, case-insensitively', () => {
  expect(findNotebookByPath(notebooks, ['Work', 'PROJECTS'])?.id).toBe('projects')
  expect(findNotebookByPath(notebooks, ['work', 'projects', 'calepin'])?.id).toBe('calepin')
})

test('finds a notebook by a single name anywhere, but not a wrong path', () => {
  expect(findNotebookByPath(notebooks, ['calepin'])?.id).toBe('calepin')
  expect(findNotebookByPath(notebooks, ['home', 'projects'])).toBeNull()
  expect(findNotebookByPath(notebooks, ['nowhere'])).toBeNull()
  expect(findNotebookByPath(notebooks, [])).toBeNull()
})

test('finds a path through the same-name sibling that holds it', () => {
  const twins = [
    notebook('work-a', null, 1, 'Work'),
    notebook('work-b', null, 2, 'Work'),
    notebook('reviews', 'work-b', 1),
  ]

  expect(findNotebookByPath(twins, ['Work', 'Reviews'])?.id).toBe('reviews')
})

test('prefers the lowest position among same-name siblings, whatever the list order', () => {
  const twins = [notebook('late', null, 3, 'Ideas'), notebook('early', null, 1, 'Ideas')]

  expect(findNotebookByPath(twins, ['Ideas'])?.id).toBe('early')
})

test('finds a single name at the shallowest depth first, then the lowest position', () => {
  const nested = [
    notebook('deep', 'projects', 1, 'Ideas'),
    notebook('second', 'home', 2, 'Ideas'),
    notebook('first', 'work', 1, 'Ideas'),
    ...notebooks,
  ]

  expect(findNotebookByPath(nested, ['ideas'])?.id).toBe('first')
})

test('lists the same-name children of a parent by position, then id', () => {
  const twins = [
    notebook('b', 'work', 2, 'Ideas'),
    notebook('c', 'work', 1, 'IDEAS'),
    notebook('a', 'work', 2, 'Ideas'),
  ]

  expect(namedChildren([...notebooks, ...twins], 'work', 'ideas').map((item) => item.id)).toEqual([
    'c',
    'a',
    'b',
  ])
  expect(namedChildren(twins, null, 'ideas')).toEqual([])
})
