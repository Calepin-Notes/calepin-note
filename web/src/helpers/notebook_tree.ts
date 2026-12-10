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
  // `path` holds the ancestors being expanded: a parent cycle (possible
  // after concurrent moves on two devices) stops instead of recursing forever.
  const grow = (
    parentId: string | null,
    depth: number,
    path: ReadonlySet<string> = new Set()
  ): NotebookNode[] =>
    (byParent.get(parentId) ?? [])
      .filter((notebook) => !path.has(notebook.id))
      .toSorted(bySiblingOrder)
      .map((notebook) => ({
        notebook,
        depth,
        children: grow(notebook.id, depth + 1, new Set([...path, notebook.id])),
      }))
  if (rootId === null) {
    return grow(null, 0)
  }
  const root = notebooks.find((notebook) => notebook.id === rootId)
  return root ? [{ notebook: root, depth: 0, children: grow(root.id, 1, new Set([root.id])) }] : []
}

/**
 * Ids of a notebook and all its descendants. Stops on a parent cycle.
 */
export function descendantIds(notebooks: readonly Notebook[], rootId: string): Set<string> {
  const byParent = Map.groupBy(notebooks, (notebook) => notebook.parent_id)
  const seen = new Set<string>()
  const collect = (id: string): string[] => {
    if (seen.has(id)) return []
    seen.add(id)
    return [id, ...(byParent.get(id) ?? []).flatMap((child) => collect(child.id))]
  }
  return new Set(collect(rootId))
}

/**
 * Whether a notebook or one of its descendants is the default notebook
 * (such a notebook cannot be deleted).
 */
export function subtreeHasDefault(notebooks: readonly Notebook[], id: string): boolean {
  const ids = descendantIds(notebooks, id)
  return notebooks.some((notebook) => notebook.is_default && ids.has(notebook.id))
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

/** Name as compared: case, outer spaces and the encoding of accents do not count. */
function nameKey(name: string): string {
  return name.normalize('NFC').trim().toLowerCase()
}

export function sameName(notebook: Notebook, name: string): boolean {
  return nameKey(notebook.name) === nameKey(name)
}

/**
 * Notebook at a path of names from the top level (`["Work", "Projects"]`,
 * case-insensitive), as written in an export or a template front matter. A
 * single name not found at the top level matches a notebook of that name
 * anywhere.
 */
export function findNotebookByPath(
  notebooks: readonly Notebook[],
  names: readonly string[]
): Notebook | null {
  if (names.length === 0) return null
  const found = names.reduce<Notebook | null>((parent, name, index) => {
    if (index > 0 && parent === null) return null
    return notebooks.find((item) => item.parent_id === (parent?.id ?? null) && sameName(item, name)) ?? null
  }, null)
  if (found) return found
  const [only] = names
  return names.length === 1 && only !== undefined
    ? (notebooks.find((item) => sameName(item, only)) ?? null)
    : null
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
 * Path labels of every notebook in one pass (each label reuses its
 * parent's), instead of one full walk per notebook.
 */
export function notebookPathLabels(notebooks: readonly Notebook[]): Map<string, string> {
  const byId = new Map(notebooks.map((notebook) => [notebook.id, notebook]))
  const labels = new Map<string, string>()
  const labelOf = (notebook: Notebook, seen: ReadonlySet<string>): string => {
    const known = labels.get(notebook.id)
    if (known !== undefined) return known
    const parent = notebook.parent_id ? byId.get(notebook.parent_id) : undefined
    const label =
      parent && !seen.has(parent.id)
        ? `${labelOf(parent, new Set([...seen, notebook.id]))} / ${notebook.name}`
        : notebook.name
    labels.set(notebook.id, label)
    return label
  }
  return new Map(notebooks.map((notebook) => [notebook.id, labelOf(notebook, new Set([notebook.id]))]))
}

/**
 * A notebook can move to the top level, or under any notebook of the list
 * (the live ones) except itself or its descendants.
 */
export function canMoveNotebook(
  notebooks: readonly Notebook[],
  id: string,
  newParentId: string | null
): boolean {
  if (newParentId === null) return true
  const parentExists = notebooks.some((notebook) => notebook.id === newParentId)
  return parentExists && !descendantIds(notebooks, id).has(newParentId)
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
  /**
   * New positions of the siblings, when the gap between two neighbours got
   * too small to split again (after many drops in the same place).
   */
  renumbered?: { id: string; position: number }[]
}

/** Below this gap, halving again would soon give two equal positions. */
const MIN_POSITION_GAP = 1e-6

function siblingsOf(
  notebooks: readonly Notebook[],
  parentId: string | null,
  excludedId: string | null = null
): Notebook[] {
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
  const insertAt = target.zone === 'before' ? index : index + 1
  const [before, after] = [siblings[insertAt - 1], siblings[insertAt]]
  const tooClose = before && after && after.position - before.position < MIN_POSITION_GAP
  if (tooClose) return renumberedPlacement(parentId, siblings, insertAt)
  return { parentId, position: positionBetween(before?.position ?? null, after?.position ?? null) }
}

/**
 * Placement at `insertAt` with every sibling renumbered 1, 2, 3…
 */
function renumberedPlacement(
  parentId: string | null,
  siblings: readonly Notebook[],
  insertAt: number
): NotebookPlacement {
  const renumbered = siblings.map((notebook, index) => ({
    id: notebook.id,
    position: index < insertAt ? index + 1 : index + 2,
  }))
  return { parentId, position: insertAt + 1, renumbered }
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
  const labels = notebookPathLabels(notebooks)
  const flatten = (nodes: NotebookNode[]): Notebook[] =>
    nodes.flatMap((node) => [node.notebook, ...flatten(node.children)])
  return flatten(buildTree(notebooks))
    .filter((notebook) => !excluded.has(notebook.id))
    .map((notebook) => ({
      value: notebook.id,
      label: labels.get(notebook.id) ?? notebook.name,
    }))
}

/**
 * Placement one step up (`-1`) or down (`1`) among a notebook's siblings
 * (keyboard reordering, SPEC §8.4), the same as dropping it before the
 * previous sibling or after the next one. `null` at the end of the line.
 */
export function planSiblingStep(
  notebooks: readonly Notebook[],
  id: string,
  direction: -1 | 1
): NotebookPlacement | null {
  const notebook = notebooks.find((item) => item.id === id)
  if (!notebook) return null
  const siblings = siblingsOf(notebooks, notebook.parent_id)
  const neighbour = siblings[siblings.findIndex((item) => item.id === id) + direction]
  if (!neighbour) return null
  return planNotebookDrop(notebooks, id, { id: neighbour.id, zone: direction === -1 ? 'before' : 'after' })
}

/** Place (1-based) of a notebook among its siblings, and how many they are. */
export function siblingRank(
  notebooks: readonly Notebook[],
  id: string
): { position: number; count: number } | null {
  const notebook = notebooks.find((item) => item.id === id)
  if (!notebook) return null
  const siblings = siblingsOf(notebooks, notebook.parent_id)
  return { position: siblings.indexOf(notebook) + 1, count: siblings.length }
}

/** The nodes a tree shows next to a notebook, itself included (`null` when it is not shown). */
function shownSiblings(nodes: readonly NotebookNode[], id: string): readonly NotebookNode[] | null {
  if (nodes.some((node) => node.notebook.id === id)) return nodes
  // Early exit: the first subtree that shows the notebook.
  for (const node of nodes) {
    const found = shownSiblings(node.children, id)
    if (found) return found
  }
  return null
}

/**
 * Whether a notebook can move one step up (-1) or down (+1) among the
 * siblings a tree shows: the first one cannot go up, the last one down,
 * and a workspace root, shown alone, moves neither way (its siblings are
 * hidden). The menu and the keyboard share this rule.
 */
export function canStepInTree(nodes: readonly NotebookNode[], id: string, direction: -1 | 1): boolean {
  const siblings = shownSiblings(nodes, id)
  if (!siblings) return false
  const index = siblings.findIndex((node) => node.notebook.id === id)
  return siblings[index + direction] !== undefined
}

/**
 * Ids of the rows a tree shows, in order: the children of a collapsed
 * notebook are hidden.
 */
export function visibleTreeIds(
  nodes: readonly NotebookNode[],
  isExpanded: (id: string) => boolean
): string[] {
  return nodes.flatMap((node) => [
    node.notebook.id,
    ...(isExpanded(node.notebook.id) ? visibleTreeIds(node.children, isExpanded) : []),
  ])
}
