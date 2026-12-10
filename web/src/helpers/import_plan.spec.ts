import { expect, test } from 'vitest'
import { entityFieldLimits, type Note, type NoteTag, type Notebook, type Tag } from '@calepin/shared'
import type { EntityWrite } from '@/db/writes'
import { buildNotebook, buildTag, type EntityContext } from './entities'
import type { ImportedNote } from './import_note'
import { planImportChunk, type ImportPlanInput } from './import_plan'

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
