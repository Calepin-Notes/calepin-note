import type { Notebook } from '@calepin/shared'

export interface NotebookNode {
  notebook: Notebook
  depth: number
  children: NotebookNode[]
}

function bySiblingOrder(a: Notebook, b: Notebook): number {
  return a.position - b.position || a.name.localeCompare(b.name)
}

/**
 * Builds the nested tree (unlimited depth) from a flat list. Orphans (parent
 * missing or deleted) are shown at the root rather than lost.
 */
export function buildTree(notebooks: readonly Notebook[], rootId: string | null = null): NotebookNode[] {
  const ids = new Set(notebooks.map((notebook) => notebook.id))
  const parentOf = (notebook: Notebook) =>
    notebook.parent_id && ids.has(notebook.parent_id) ? notebook.parent_id : null
  const byParent = Map.groupBy(notebooks, (notebook) => parentOf(notebook))
  const grow = (parentId: string | null, depth: number): NotebookNode[] =>
    (byParent.get(parentId) ?? [])
      .toSorted(bySiblingOrder)
      .map((notebook) => ({ notebook, depth, children: grow(notebook.id, depth + 1) }))
  if (rootId === null) {
    return grow(null, 0)
  }
  const root = notebooks.find((notebook) => notebook.id === rootId)
  return root ? [{ notebook: root, depth: 0, children: grow(root.id, 1) }] : []
}

/**
 * Ids of a notebook and all its descendants.
 */
export function descendantIds(notebooks: readonly Notebook[], rootId: string): Set<string> {
  const byParent = Map.groupBy(notebooks, (notebook) => notebook.parent_id)
  const collect = (id: string): string[] => [
    id,
    ...(byParent.get(id) ?? []).flatMap((child) => collect(child.id)),
  ]
  return new Set(collect(rootId))
}

/**
 * Chain of notebooks from the root down to `id` (inclusive).
 */
export function notebookPath(notebooks: readonly Notebook[], id: string): Notebook[] {
  const byId = new Map(notebooks.map((notebook) => [notebook.id, notebook]))
  const path: Notebook[] = []
  let current = byId.get(id)
  while (current && !path.includes(current)) {
    path.unshift(current)
    current = current.parent_id ? byId.get(current.parent_id) : undefined
  }
  return path
}

/**
 * Path as text: "Work / Projects".
 */
export function notebookPathLabel(notebooks: readonly Notebook[], id: string): string {
  return notebookPath(notebooks, id)
    .map((notebook) => notebook.name)
    .join(' / ')
}

/**
 * A notebook can move under any notebook except itself or its descendants.
 */
export function canMoveNotebook(
  notebooks: readonly Notebook[],
  id: string,
  newParentId: string | null
): boolean {
  return newParentId === null || !descendantIds(notebooks, id).has(newParentId)
}

/**
 * Position strictly between two neighbours, so reordering writes one row.
 */
export function positionBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return 1
  if (before === null) return (after as number) - 1
  if (after === null) return before + 1
  return (before + after) / 2
}

/**
 * Position after the last child of a parent.
 */
export function nextChildPosition(notebooks: readonly Notebook[], parentId: string | null): number {
  const siblings = notebooks.filter((notebook) => notebook.parent_id === parentId)
  return positionBetween(
    siblings.reduce<number | null>((max, n) => (max === null || n.position > max ? n.position : max), null),
    null
  )
}

export type DropZone = 'before' | 'inside' | 'after'

/**
 * Where a dragged notebook lands on a row: top quarter before, bottom
 * quarter after, middle inside.
 */
export function dropZone(offsetY: number, height: number): DropZone {
  if (offsetY < height / 4) return 'before'
  if (offsetY > (height * 3) / 4) return 'after'
  return 'inside'
}

export interface NotebookPlacement {
  parentId: string | null
  position: number
}

function siblingsOf(notebooks: readonly Notebook[], parentId: string | null, excludedId: string): Notebook[] {
  return notebooks
    .filter((notebook) => notebook.parent_id === parentId && notebook.id !== excludedId)
    .toSorted(bySiblingOrder)
}

/**
 * New parent and position of a notebook dropped on another one, or null when
 * the move is not allowed (into itself or one of its descendants).
 */
export function planNotebookDrop(
  notebooks: readonly Notebook[],
  draggedId: string,
  target: { id: string; zone: DropZone }
): NotebookPlacement | null {
  const targetNotebook = notebooks.find((notebook) => notebook.id === target.id)
  if (!targetNotebook || draggedId === target.id) return null
  const parentId = target.zone === 'inside' ? target.id : targetNotebook.parent_id
  if (!canMoveNotebook(notebooks, draggedId, parentId)) return null
  if (target.zone === 'inside') {
    return {
      parentId,
      position: nextChildPosition(
        notebooks.filter((n) => n.id !== draggedId),
        parentId
      ),
    }
  }
  const siblings = siblingsOf(notebooks, parentId, draggedId)
  const index = siblings.findIndex((notebook) => notebook.id === target.id)
  const [before, after] =
    target.zone === 'before' ? [siblings[index - 1], siblings[index]] : [siblings[index], siblings[index + 1]]
  return { parentId, position: positionBetween(before?.position ?? null, after?.position ?? null) }
}

export interface NotebookOption {
  value: string
  label: string
}

/**
 * Tree in display order as select options labelled with their full path
 * ("Work / Projects"). `excluded` subtrees are left out (a notebook cannot
 * move into itself).
 */
export function notebookOptions(
  notebooks: readonly Notebook[],
  excludedId: string | null = null
): NotebookOption[] {
  const excluded = excludedId ? descendantIds(notebooks, excludedId) : new Set<string>()
  const flatten = (nodes: NotebookNode[]): Notebook[] =>
    nodes.flatMap((node) => [node.notebook, ...flatten(node.children)])
  return flatten(buildTree(notebooks))
    .filter((notebook) => !excluded.has(notebook.id))
    .map((notebook) => ({
      value: notebook.id,
      label: notebookPathLabel(notebooks, notebook.id),
    }))
}
