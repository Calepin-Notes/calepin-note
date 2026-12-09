import type { Notebook } from '@calepin/shared'
import { cleanNotebookName } from './field_limits'
import { findNotebookByPath, namedChildren, sameName } from './notebook_tree'

/**
 * Where a note created from a template goes: an existing notebook, or a
 * chain of notebooks to create (`names`, top-down) under `parentId`.
 */
export type TemplateNotebookPlan =
  { kind: 'existing'; id: string } | { kind: 'create'; parentId: string | null; names: string[] }

interface PathPrefix {
  /** Deepest notebook of the path that exists. */
  parent: Notebook | null
  /** Names below it that do not exist yet. */
  missing: string[]
}

/**
 * Follows `names` down from `start` (the top level when `null`) as far as
 * existing notebooks go; among same-name siblings, the lowest position.
 */
function existingPrefix(
  notebooks: readonly Notebook[],
  start: Notebook | null,
  names: readonly string[]
): PathPrefix {
  const [first, ...rest] = names
  const [child] = first === undefined ? [] : namedChildren(notebooks, start?.id ?? null, first)
  return child ? existingPrefix(notebooks, child, rest) : { parent: start, missing: [...names] }
}

/**
 * Root of the active workspace: the notebook of `scope` whose parent lies
 * outside it.
 */
function workspaceRoot(notebooks: readonly Notebook[], scope: ReadonlySet<string>): Notebook | null {
  return (
    notebooks.find((item) => scope.has(item.id) && !(item.parent_id && scope.has(item.parent_id))) ?? null
  )
}

/**
 * The deepest existing notebook when the whole path exists, otherwise the
 * missing names to create below it; `null` for an empty path.
 */
function fromPrefix({ parent, missing }: PathPrefix): TemplateNotebookPlan | null {
  if (missing.length > 0) return { kind: 'create', parentId: parent?.id ?? null, names: missing }
  return parent ? { kind: 'existing', id: parent.id } : null
}

/** Path read below the workspace root, which may start with the root's own name. */
function prefixBelowRoot(
  notebooks: readonly Notebook[],
  root: Notebook,
  names: readonly string[]
): PathPrefix {
  const [first, ...rest] = names
  const relative = first !== undefined && sameName(root, first) ? rest : [...names]
  return existingPrefix(notebooks, root, relative)
}

/**
 * Inside a workspace, in this order: the path below the workspace root,
 * the path (or single name) among the workspace's notebooks, then the
 * path from the top level when it leads into the workspace. A notebook
 * found only outside the workspace keeps the caller's notebook (`null`);
 * a missing path is created under the workspace root, so the note stays
 * visible.
 */
function plannedInWorkspace(
  notebooks: readonly Notebook[],
  names: readonly string[],
  scope: ReadonlySet<string>
): TemplateNotebookPlan | null {
  const root = workspaceRoot(notebooks, scope)
  const local = root ? prefixBelowRoot(notebooks, root, names) : null
  if (local?.missing.length === 0) return fromPrefix(local)
  const inScope = findNotebookByPath(
    notebooks.filter((item) => scope.has(item.id)),
    names
  )
  if (inScope) return { kind: 'existing', id: inScope.id }
  if (findNotebookByPath(notebooks, names)) return null
  const global = existingPrefix(notebooks, null, names)
  if (global.parent) return scope.has(global.parent.id) ? fromPrefix(global) : null
  return local ? fromPrefix(local) : null
}

/**
 * Notebook of a note created from a template naming `names` (SPEC §8.6). An
 * existing notebook is used when it lies in the active workspace `scope`
 * (`null` outside a workspace; see `plannedInWorkspace` for the order of
 * the lookups inside one). A missing one is created, with its missing
 * parents, below the deepest existing part of the path, or under the
 * workspace root. `null`: the note goes to the notebook the caller chose
 * (no path, or a notebook outside the workspace).
 */
export function planTemplateNotebook(
  notebooks: readonly Notebook[],
  names: readonly string[],
  scope: ReadonlySet<string> | null
): TemplateNotebookPlan | null {
  const cleaned = names.map(cleanNotebookName).filter((name) => name !== '')
  if (cleaned.length === 0) return null
  if (scope !== null) return plannedInWorkspace(notebooks, cleaned, scope)
  const found = findNotebookByPath(notebooks, cleaned)
  return found ? { kind: 'existing', id: found.id } : fromPrefix(existingPrefix(notebooks, null, cleaned))
}
