import { untitledFileName, type Notebook, type Tag } from '@calepin/shared'
import type { EntityWrite } from '@/db/writes'
import { buildNote, buildNoteTag, buildNotebook, buildTag, type EntityContext } from './entities'
import { cleanNotebookName } from './field_limits'
import type { ImportedNote } from './import_note'
import { nextChildPosition, sameName } from './notebook_tree'
import { pastelForId } from './pastel'
import { resolveTagNames, tagKey } from './tags'

/**
 * Plans the local writes of a batch of imported notes (SPEC §8.8): folders
 * become nested notebooks, reused when one of that name already sits at the
 * same place; tags are reused by name; every note is a new note.
 */
export interface ImportPlanInput {
  notes: readonly ImportedNote[]
  /** Live notebooks and tags, as stored. */
  notebooks: readonly Notebook[]
  tags: readonly Tag[]
  /** Notebook the import goes into; `null` for the top level. */
  targetId: string | null
  /** Where files without a folder go when the target is the top level. */
  defaultNotebookId: string
  newContext: () => EntityContext
}

export interface ImportCounts {
  notebooks: number
  notes: number
  tags: number
}

export interface ImportPlan {
  writes: EntityWrite[]
  created: ImportCounts
}

interface NotebookState {
  all: Notebook[]
  created: Notebook[]
}

function importedNotebookName(name: string): string {
  return cleanNotebookName(name) || untitledFileName
}

interface ChildRequest {
  state: NotebookState
  parentId: string | null
  name: string
  input: ImportPlanInput
}

/** Finds or creates the child `name` of `parentId`; resolves to its id. */
function ensureChild({ state, parentId, name, input }: ChildRequest): string {
  const wanted = importedNotebookName(name)
  const found = state.all.find((item) => item.parent_id === parentId && sameName(item, wanted))
  if (found) return found.id
  const notebook = buildNotebook(input.newContext(), {
    name: wanted,
    parentId,
    position: nextChildPosition(state.all, parentId),
  })
  state.all.push(notebook)
  state.created.push(notebook)
  return notebook.id
}

/** Notebook of each note, creating the missing ones along the way. */
function placeNotes(input: ImportPlanInput, state: NotebookState): string[] {
  const targetId = state.all.some((item) => item.id === input.targetId) ? input.targetId : null
  return input.notes.map((note) => {
    const deepest = note.notebook.reduce<string | null>(
      (parentId, name) => ensureChild({ state, parentId, name, input }),
      targetId
    )
    return deepest ?? input.defaultNotebookId
  })
}

function tagWrites(input: ImportPlanInput, noteIds: readonly string[]) {
  const names = input.notes.flatMap((note) => note.tags)
  const { all, created } = resolveTagNames(input.tags, names, (name) => {
    const tag = buildTag(input.newContext(), name, 'mint')
    return { ...tag, color: pastelForId(tag.id) }
  })
  const byKey = new Map(all.map((tag) => [tagKey(tag.name), tag]))
  const links = input.notes.flatMap((note, index) =>
    [...new Set(note.tags.map(tagKey))]
      .map((key) => byKey.get(key))
      .filter((tag): tag is Tag => tag !== undefined)
      .map((tag) => buildNoteTag(input.newContext(), noteIds[index] ?? '', tag.id))
  )
  return { created, links }
}

export function planImportChunk(input: ImportPlanInput): ImportPlan {
  const state: NotebookState = { all: [...input.notebooks], created: [] }
  const notebookIds = placeNotes(input, state)
  const notes = input.notes.map((note, index) => ({
    ...buildNote(input.newContext(), {
      notebookId: notebookIds[index] ?? input.defaultNotebookId,
      title: note.title,
      body: note.body,
      status: note.status,
    }),
    pinned: note.pinned,
    created_at: note.created_at,
    updated_at: note.updated_at,
  }))
  const tags = tagWrites(
    input,
    notes.map((note) => note.id)
  )
  return {
    writes: [
      ...state.created.map((record) => ({ entity: 'notebooks' as const, record })),
      ...tags.created.map((record) => ({ entity: 'tags' as const, record })),
      ...notes.map((record) => ({ entity: 'notes' as const, record })),
      ...tags.links.map((record) => ({ entity: 'note_tags' as const, record })),
    ],
    created: { notebooks: state.created.length, notes: notes.length, tags: tags.created.length },
  }
}
