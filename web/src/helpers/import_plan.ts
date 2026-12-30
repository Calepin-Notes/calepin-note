import { untitledFileName, type Notebook, type Tag } from '@calepin/shared'
import type { EntityWrite } from '@/db/writes'
import { buildNote, buildNoteTag, buildNotebook, buildTag, type EntityContext } from './entities'
import { cleanNotebookName, limitNoteText } from './field_limits'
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
  /** Id of the note written for each imported note, in the same order. */
  noteIds: string[]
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
    noteIds: notes.map((note) => note.id),
  }
}

/** What tells a stored note from another, for `findImportedNotes`. */
export interface PlacedNote {
  id: string
  title: string
  notebook_id: string
  trashed_at: string | null
}

export interface ImportedNoteQuery<T extends PlacedNote> {
  /** The note as its file reads today. */
  note: Pick<ImportedNote, 'title' | 'notebook'>
  /** Live notes and notebooks, as stored. */
  notes: readonly T[]
  notebooks: readonly Notebook[]
  /** Same meaning as for the import that wrote the notes. */
  targetId: string | null
  defaultNotebookId: string
}

/** The notebook an import placed (or would place) the note in, when it exists. */
function importedNotebookId<T extends PlacedNote>(query: ImportedNoteQuery<T>): string | null {
  const targetId = query.notebooks.some((item) => item.id === query.targetId) ? query.targetId : null
  const deepest = query.note.notebook.reduce<string | null | undefined>((parentId, name) => {
    if (parentId === undefined) return undefined
    const wanted = importedNotebookName(name)
    return query.notebooks.find((item) => item.parent_id === parentId && sameName(item, wanted))?.id
  }, targetId)
  return deepest === undefined ? null : (deepest ?? query.defaultNotebookId)
}

/**
 * Notes an earlier import of the same file wrote, out of the trash: same
 * title, in the notebook the file goes to. A note renamed or moved since is
 * not found; a file imported twice finds both notes.
 */
export function findImportedNotes<T extends PlacedNote>(query: ImportedNoteQuery<T>): T[] {
  const notebookId = importedNotebookId(query)
  if (notebookId === null) return []
  const { title } = limitNoteText({ title: query.note.title })
  return query.notes.filter(
    (note) => note.notebook_id === notebookId && note.title === title && note.trashed_at === null
  )
}

/** A stored note and the images still missing from it, for `findMovedNote`. */
export interface NoteAwaitingImages {
  id: string
  created_at: string
  trashed_at: string | null
  /** Names of its image markers. */
  images: readonly string[]
}

/**
 * The note an earlier import wrote for a file, renamed or moved since: it
 * keeps the creation date read from the file and still waits for one of its
 * images. Null when several notes fit: an image must not land in the wrong one.
 */
export function findMovedNote<T extends NoteAwaitingImages>(
  file: Pick<NoteAwaitingImages, 'created_at' | 'images'>,
  notes: readonly T[]
): T | null {
  const wanted = new Set(file.images)
  const [found, ...others] = notes.filter(
    (note) =>
      note.trashed_at === null &&
      note.created_at === file.created_at &&
      note.images.some((name) => wanted.has(name))
  )
  return found && others.length === 0 ? found : null
}
