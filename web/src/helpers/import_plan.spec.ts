import { expect, test } from 'vitest'
import { entityFieldLimits, type Note, type NoteTag, type Notebook, type Tag } from '@calepin/shared'
import type { EntityWrite } from '@/db/writes'
import { buildNotebook, buildTag, type EntityContext } from './entities'
import type { ImportedNote } from './import_note'
import { findImportedNotes, findMovedNote, planImportChunk, type ImportPlanInput } from './import_plan'

const now = '2026-12-10T12:00:00.000Z'

function contexts(): () => EntityContext {
  let count = 0
  return () => ({ userId: 'u1', id: `id-${(count += 1)}`, now })
}

function imported(overrides: Partial<ImportedNote>): ImportedNote {
  return {
    path: 'note.md',
    notebook: [],
    title: 'Note',
    body: '',
    tags: [],
    status: 'none',
    pinned: false,
    created_at: '2024-05-01T08:00:00.000Z',
    updated_at: '2024-06-01T09:00:00.000Z',
    images: 0,
    inlineImages: [],
    truncated: false,
    ...overrides,
  }
}

const inbox = buildNotebook(
  { userId: 'u1', id: 'inbox', now },
  { name: 'Inbox', parentId: null, position: 1, isDefault: true }
)

function plan(input: Partial<ImportPlanInput> & Pick<ImportPlanInput, 'notes'>) {
  return planImportChunk({
    notebooks: [inbox],
    tags: [],
    targetId: null,
    defaultNotebookId: inbox.id,
    newContext: contexts(),
    ...input,
  })
}

function records<E extends EntityWrite['entity']>(writes: readonly EntityWrite[], entity: E) {
  return writes.filter((write) => write.entity === entity).map((write) => write.record) as Extract<
    EntityWrite,
    { entity: E }
  >['record'][]
}

test('creates nested notebooks from folders, once per folder', () => {
  const result = plan({
    notes: [
      imported({ notebook: ['Work', 'Projects'], title: 'Roadmap' }),
      imported({ notebook: ['Work', 'Projects'], title: 'Budget' }),
      imported({ notebook: ['Work'], title: 'Team' }),
    ],
  })

  const notebooks = records(result.writes, 'notebooks') as Notebook[]
  const notes = records(result.writes, 'notes') as Note[]
  const [work, projects] = notebooks
  expect(notebooks.map((notebook) => notebook.name)).toEqual(['Work', 'Projects'])
  expect(work?.parent_id).toBeNull()
  expect(projects?.parent_id).toBe(work?.id)
  expect(notes.map((note) => note.notebook_id)).toEqual([projects?.id, projects?.id, work?.id])
  expect(result.created).toEqual({ notebooks: 2, notes: 3, tags: 0 })
})

test('reuses an existing notebook of the same name at the same place', () => {
  const work = buildNotebook({ userId: 'u1', id: 'work', now }, { name: 'Work', parentId: null, position: 2 })

  const result = plan({ notebooks: [inbox, work], notes: [imported({ notebook: [' work ', 'New'] })] })

  const notebooks = records(result.writes, 'notebooks') as Notebook[]
  expect(notebooks).toHaveLength(1)
  expect(notebooks[0]).toMatchObject({ name: 'New', parent_id: 'work' })
})

test('places new top-level notebooks after the existing ones', () => {
  const result = plan({ notes: [imported({ notebook: ['A'] }), imported({ notebook: ['B'] })] })

  const notebooks = records(result.writes, 'notebooks') as Notebook[]
  expect(notebooks.map((notebook) => notebook.position)).toEqual([2, 3])
})

test('sends files without a folder to the default notebook', () => {
  const result = plan({ notes: [imported({})] })

  expect((records(result.writes, 'notes') as Note[])[0]?.notebook_id).toBe('inbox')
  expect(result.created.notebooks).toBe(0)
})

test('imports under the chosen notebook', () => {
  const target = buildNotebook(
    { userId: 'u1', id: 'target', now },
    { name: 'Old', parentId: null, position: 2 }
  )

  const result = plan({
    notebooks: [inbox, target],
    targetId: 'target',
    notes: [imported({ title: 'Loose' }), imported({ notebook: ['Sub'], title: 'Nested' })],
  })

  const [sub] = records(result.writes, 'notebooks') as Notebook[]
  const notes = records(result.writes, 'notes') as Note[]
  expect(sub).toMatchObject({ name: 'Sub', parent_id: 'target' })
  expect(notes.map((note) => note.notebook_id)).toEqual(['target', sub?.id])
})

test('falls back to the top level when the chosen notebook is gone', () => {
  const result = plan({ targetId: 'deleted', notes: [imported({ notebook: ['Sub'] }), imported({})] })

  const [sub] = records(result.writes, 'notebooks') as Notebook[]
  expect(sub?.parent_id).toBeNull()
  expect((records(result.writes, 'notes') as Note[])[1]?.notebook_id).toBe('inbox')
})

test('keeps the dates, status and pin of the imported note', () => {
  const result = plan({ notes: [imported({ title: 'Kept', body: 'Text', status: 'active', pinned: true })] })

  expect((records(result.writes, 'notes') as Note[])[0]).toMatchObject({
    title: 'Kept',
    body: 'Text',
    status: 'active',
    pinned: true,
    created_at: '2024-05-01T08:00:00.000Z',
    updated_at: '2024-06-01T09:00:00.000Z',
    revision: 0,
    user_id: 'u1',
  })
})

test('gives every note a new id', () => {
  const result = plan({ notes: [imported({}), imported({})] })

  const ids = (records(result.writes, 'notes') as Note[]).map((note) => note.id)
  expect(new Set(ids).size).toBe(2)
})

test('reuses tags by name and creates the missing ones once', () => {
  const idea = buildTag({ userId: 'u1', id: 'idea', now }, 'Idea', 'mint')

  const result = plan({
    tags: [idea],
    notes: [imported({ tags: ['idea', 'Todo', 'todo'] }), imported({ tags: ['TODO'] })],
  })

  const tags = records(result.writes, 'tags') as Tag[]
  const links = records(result.writes, 'note_tags') as NoteTag[]
  const notes = records(result.writes, 'notes') as Note[]
  expect(tags.map((tag) => tag.name)).toEqual(['Todo'])
  expect(links.map((link) => [link.note_id, link.tag_id])).toEqual([
    [notes[0]?.id, 'idea'],
    [notes[0]?.id, tags[0]?.id],
    [notes[1]?.id, tags[0]?.id],
  ])
  expect(result.created.tags).toBe(1)
})

test('clamps long names and names an empty folder', () => {
  const long = 'x'.repeat(entityFieldLimits.notebookName + 50)

  const result = plan({ notes: [imported({ notebook: [long] }), imported({ notebook: ['  '] })] })

  const notebooks = records(result.writes, 'notebooks') as Notebook[]
  expect(notebooks[0]?.name).toHaveLength(entityFieldLimits.notebookName)
  expect(notebooks[1]?.name).toBe('untitled')
})

test('writes notebooks before the notes they hold', () => {
  const result = plan({ notes: [imported({ notebook: ['A'], tags: ['t'] })] })

  expect(result.writes.map((write) => write.entity)).toEqual(['notebooks', 'tags', 'notes', 'note_tags'])
})

test('gives the id of each note written, in the order of the imported notes', () => {
  const { writes, noteIds } = plan({ notes: [imported({ title: 'A' }), imported({ title: 'B' })] })

  const titles = new Map(
    writes.flatMap((write) =>
      write.entity === 'notes' ? [[write.record.id, write.record.title] as const] : []
    )
  )
  expect(noteIds.map((id) => titles.get(id))).toEqual(['A', 'B'])
})

const work = buildNotebook({ userId: 'u1', id: 'work', now }, { name: 'Work', parentId: null, position: 2 })
const projects = buildNotebook(
  { userId: 'u1', id: 'projects', now },
  { name: 'Projects', parentId: 'work', position: 1 }
)
const stored = [
  { id: 'n1', title: 'Roadmap', notebook_id: 'projects', trashed_at: null },
  { id: 'n2', title: 'Roadmap', notebook_id: 'projects', trashed_at: null },
  { id: 'n3', title: 'Roadmap', notebook_id: 'work', trashed_at: null },
  { id: 'n4', title: 'Roadmap', notebook_id: 'projects', trashed_at: now },
  { id: 'n5', title: 'Loose', notebook_id: 'inbox', trashed_at: null },
  { id: 'n6', title: 'Loose', notebook_id: 'work', trashed_at: null },
]

function find(note: { title: string; notebook: string[] }, targetId: string | null = null) {
  return findImportedNotes({
    note,
    notes: stored,
    notebooks: [inbox, work, projects],
    targetId,
    defaultNotebookId: 'inbox',
  }).map((found) => found.id)
}

test('finds every note an earlier import wrote for a file, out of the trash', () => {
  expect(find({ title: 'Roadmap', notebook: ['work', 'PROJECTS'] })).toEqual(['n1', 'n2'])
})

test('looks under the import target, and in the default notebook for a file without folder', () => {
  expect(find({ title: 'Roadmap', notebook: ['Projects'] }, 'work')).toEqual(['n1', 'n2'])
  expect(find({ title: 'Loose', notebook: [] })).toEqual(['n5'])
  expect(find({ title: 'Loose', notebook: [] }, 'work')).toEqual(['n6'])
})

test('finds nothing for a notebook that does not exist or a title that changed', () => {
  expect(find({ title: 'Roadmap', notebook: ['Work', 'Archive'] })).toEqual([])
  expect(find({ title: 'Roadmap v2', notebook: ['Work', 'Projects'] })).toEqual([])
})

test('compares the title as the import stored it, cut at its limit', () => {
  const long = 'x'.repeat(entityFieldLimits.title + 10)
  const notes = [
    { id: 'n1', title: long.slice(0, entityFieldLimits.title), notebook_id: 'inbox', trashed_at: null },
  ]

  const found = findImportedNotes({
    note: { title: long, notebook: [] },
    notes,
    notebooks: [inbox],
    targetId: null,
    defaultNotebookId: 'inbox',
  })

  expect(found).toHaveLength(1)
})

const created = '2024-01-02T00:00:00.000Z'
const waiting = (id: string, overrides: object = {}) => ({
  id,
  created_at: created,
  trashed_at: null,
  images: ['map.png'],
  ...overrides,
})

test('finds a note renamed or moved since the import by its creation date and its missing images', () => {
  const notes = [
    waiting('date', { created_at: now }),
    waiting('trash', { trashed_at: now }),
    waiting('other', { images: ['cat.png'] }),
    waiting('found'),
  ]

  expect(findMovedNote({ created_at: created, images: ['map.png', 'b.png'] }, notes)?.id).toBe('found')
})

test('does not choose between two notes that both fit', () => {
  const notes = [waiting('a'), waiting('b')]

  expect(findMovedNote({ created_at: created, images: ['map.png'] }, notes)).toBeNull()
})
