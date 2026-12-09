import type { Notebook } from '@calepin/shared'
import { cleanNotebookName } from './field_limits'
import { findNotebookByPath, sameName } from './notebook_tree'

/**
 * Where a note created from a template goes: an existing notebook, or a
 * chain of notebooks to create (`names`, top-down) under `parentId`.
 */
export type TemplateNotebookPlan =
  | { kind: 'existing'; id: string }
  | { kind: 'create'; parentId: string | null; names: string[] }

interface PathPrefix {
  /** Deepest notebook of the path that exists. */
  parent: Notebook | null
  /** Names below it that do not exist yet. */
  missing: string[]
}

/**
 * Follows `names` down from `start` (the top level when `null`) as far as
 * existing notebooks go.
 */
function existingPrefix(notebooks: readonly Notebook[], start: Notebook | null, names: readonly string[]): PathPrefix {
  const [first, ...rest] = names
  const child =
    first === undefined
      ? undefined
      : notebooks.find((item) => item.parent_id === (start?.id ?? null) && sameName(item, first))
  return child ? existingPrefix(notebooks, child, rest) : { parent: start, missing: [...names] }
}

/**
 * Root of the active workspace: the notebook of `scope` whose parent lies
 * outside it.
 */
function workspaceRoot(notebooks: readonly Notebook[], scope: ReadonlySet<string>): Notebook | null {
  return notebooks.find((item) => scope.has(item.id) && !(item.parent_id && scope.has(item.parent_id))) ?? null
}

function created(parentId: string | null, names: string[]): TemplateNotebookPlan | null {
  return names.length > 0 ? { kind: 'create', parentId, names } : null
}

/**
 * Missing path inside a workspace: created under the workspace root (the
 * path may start with the root's own name), so the note stays visible.
 */
function plannedInWorkspace(
  notebooks: readonly Notebook[],
  names: readonly string[],
  scope: ReadonlySet<string>
): TemplateNotebookPlan | null {
  const root = workspaceRoot(notebooks, scope)
  if (!root) return null
  const [first, ...rest] = names
  const relative = first !== undefined && sameName(root, first) ? rest : [...names]
  const { parent, missing } = existingPrefix(notebooks, root, relative)
  return created(parent?.id ?? root.id, missing)
}

/**
 * Notebook of a note created from a template naming `names` (SPEC §8.6). An
 * existing notebook is used when it lies in the active workspace `scope`
 * (`null` outside a workspace). A missing one is created, with its missing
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
  const found = findNotebookByPath(notebooks, cleaned)
  if (found) return scope === null || scope.has(found.id) ? { kind: 'existing', id: found.id } : null
  const { parent, missing } = existingPrefix(notebooks, null, cleaned)
  if (scope === null) return created(parent?.id ?? null, missing)
  if (parent) return scope.has(parent.id) ? created(parent.id, missing) : null
  return plannedInWorkspace(notebooks, cleaned, scope)
}
