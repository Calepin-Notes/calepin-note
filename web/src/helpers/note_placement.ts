import { allowsNewNotes, type NoteView } from './note_filters'

export interface PlacementContext {
  defaultNotebookId: string | null
  /** Active workspace, if any. */
  workspaceId: string | null
  /** Notebooks of the active workspace, `null` outside a workspace. */
  workspaceScope: ReadonlySet<string> | null
}

/**
 * Notebook that receives a note whose own notebook is unknown: the default
 * notebook, unless it lies outside the active workspace, in which case the
 * workspace's root notebook (so the note stays visible).
 */
export function fallbackNotebookId(context: PlacementContext): string | null {
  const { defaultNotebookId, workspaceId, workspaceScope } = context
  if (workspaceId === null || workspaceScope === null) return defaultNotebookId
  const defaultIsInside = defaultNotebookId !== null && workspaceScope.has(defaultNotebookId)
  return defaultIsInside ? defaultNotebookId : workspaceId
}

/**
 * Notebook of a note created from a view: the viewed notebook, otherwise the
 * fallback one. Nothing is created from the trash or the conflicts.
 */
export function newNoteNotebookId(view: NoteView, context: PlacementContext): string | null {
  if (!allowsNewNotes(view)) return null
  if (view.kind === 'notebook') return view.id
  return fallbackNotebookId(context)
}

/**
 * A notebook named for a new note (by a template), kept only when it lies
 * in the active workspace (`scope`, `null` outside a workspace): a note
 * created elsewhere would vanish from the current view. `null`: not kept.
 */
export function notebookInScope(
  notebookId: string | null | undefined,
  scope: ReadonlySet<string> | null
): string | null {
  if (!notebookId) return null
  return scope === null || scope.has(notebookId) ? notebookId : null
}
