import { afterEach, beforeEach, expect, test } from 'vitest'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { eventually, startTestLibrary, storedNote } from '@/test/library'
import { useLocalDatabase } from '@/db/session'
import { LocalApiError } from '@/helpers/local_api_routes'
import { useLibraryStore } from './library'
import { useLocalApiNotesStore } from './local_api_notes'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'
import { useTagsStore } from './tags'
import { useTemplatesStore } from './templates'

let inboxId: string

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
})
afterEach(() => useLibraryStore().stop())

async function refusal(work: () => Promise<unknown>): Promise<LocalApiError> {
  try {
    await work()
  } catch (error) {
    if (error instanceof LocalApiError) return error
  }
  throw new Error('expected a refusal')
}

async function noteWith(fields: { title?: string; body?: string } = {}) {
  const note = await useNotesStore().create(inboxId, { title: fields.title })
  if (fields.body !== undefined) await useNotesStore().update(note.id, { body: fields.body })
  await eventually(() => expect(useNotesStore().byId.has(note.id)).toBe(true))
  return note
}

async function outboxCount(): Promise<number> {
  return useLocalDatabase().outbox.count()
}

test('creates a note in the default notebook, with its tags, queued for the sync', async () => {
  const api = useLocalApiNotesStore()

  const created = await api.createNote(
    { title: 'From a script', body: 'Hello', tags: ['inbox', 'Inbox'] },
    'en'
  )

  expect(created).toMatchObject({ title: 'From a script', notebook_id: inboxId, revision: 0, trashed: false })
  expect((await storedNote(created.id))?.body).toBe('Hello')
  await eventually(() =>
    expect(
      useTagsStore()
        .tagsOf(created.id)
        .map((tag) => tag.name)
    ).toEqual(['inbox'])
  )
  const entities = (await useLocalDatabase().outbox.toArray()).map((entry) => entry.entity)
  expect(entities).toEqual(expect.arrayContaining(['notes', 'tags', 'note_tags']))
})

test('creates a note from a template, which fills what the request leaves out', async () => {
  const template = await useTemplatesStore().create('Daily', '---\ntags: [daily]\nstatus: active\n---\nToday')
  await eventually(() => expect(useTemplatesStore().byId.has(template.id)).toBe(true))

  const created = await useLocalApiNotesStore().createNote({ template: template.id }, 'en')

  expect(created).toMatchObject({ title: 'Daily', status: 'active' })
  expect((await storedNote(created.id))?.body).toContain('Today')
})

test('refuses an unknown template or notebook, writing nothing', async () => {
  const api = useLocalApiNotesStore()
  const before = await outboxCount()

  const template = await refusal(() =>
    api.createNote({ template: '01890a5d-ac96-774b-bcce-b302099a8057' }, 'en')
  )
  const notebook = await refusal(() => api.createNote({ notebook: 'Nowhere' }, 'en'))

  expect(template).toMatchObject({ status: 404, code: 'template_not_found' })
  expect(notebook).toMatchObject({ status: 404, code: 'notebook_not_found' })
  expect(await outboxCount()).toBe(before)
})

test('reads a whole note with its notebook and tags', async () => {
  const note = await noteWith({ title: 'Plan', body: 'Steps' })
  await useTagsStore().addToNotes([note.id], 'work')
  await eventually(() => expect(useTagsStore().tagsOf(note.id)).toHaveLength(1))

  const read = await useLocalApiNotesStore().readNote(note.id)

  expect(read).toMatchObject({
    title: 'Plan',
    body: 'Steps',
    notebook: { id: inboxId, name: 'Inbox' },
    tags: ['work'],
  })
})

test('a missing note answers 404', async () => {
  const error = await refusal(() => useLocalApiNotesStore().readNote('01890a5d-ac96-774b-bcce-b302099a8057'))

  expect(error.status).toBe(404)
})

test('searches the local notes', async () => {
  await noteWith({ title: 'Café', body: 'menu' })
  await noteWith({ title: 'Taxes' })

  const found = await useLocalApiNotesStore().searchNotes({ query: 'cafe', limit: 20 })

  expect(found.notes.map((note) => note.title)).toEqual(['Café'])
})

test('finds a note changed after an earlier search', async () => {
  const note = await noteWith({ title: 'Draft' })
  const notes = useLocalApiNotesStore()
  await notes.searchNotes({ query: 'draft', limit: 20 })

  await notes.updateNote(note.id, { baseRevision: 0, body: 'zucchini soup' })

  await eventually(async () =>
    expect(
      (await notes.searchNotes({ query: 'zucchini', limit: 20 })).notes.map((hit) => hit.excerpt)
    ).toEqual(['zucchini soup'])
  )
})

test('updates a note read at its revision and replaces its tags', async () => {
  const note = await noteWith({ title: 'Old' })
  await useTagsStore().addToNotes([note.id], 'gone')

  const updated = await useLocalApiNotesStore().updateNote(note.id, {
    baseRevision: 0,
    title: 'New',
    tags: ['kept'],
  })

  expect(updated.title).toBe('New')
  expect((await storedNote(note.id))?.title).toBe('New')
  await eventually(() =>
    expect(
      useTagsStore()
        .tagsOf(note.id)
        .map((tag) => tag.name)
    ).toEqual(['kept'])
  )
})

test('refuses an update of a note changed since it was read', async () => {
  const note = await noteWith({ title: 'Mine' })

  const error = await refusal(() =>
    useLocalApiNotesStore().updateNote(note.id, { baseRevision: 3, title: 'Theirs' })
  )

  expect(error).toMatchObject({ status: 409, code: 'revision_conflict' })
  expect(error.details).toMatchObject({ current: { id: note.id, revision: 0 } })
  expect((await storedNote(note.id))?.title).toBe('Mine')
})

test('appends on a new line', async () => {
  const note = await noteWith({ body: 'First' })

  await useLocalApiNotesStore().appendToNote(note.id, 'Second')

  expect((await storedNote(note.id))?.body).toBe('First\nSecond')
})

test('sets a status', async () => {
  const note = await noteWith()

  const written = await useLocalApiNotesStore().setStatus(note.id, 'completed')

  expect(written.status).toBe('completed')
  expect((await storedNote(note.id))?.status).toBe('completed')
})

test('moves a note to the trash, never deleting it', async () => {
  const note = await noteWith()

  const written = await useLocalApiNotesStore().trashNote(note.id)

  expect(written.trashed).toBe(true)
  const stored = await storedNote(note.id)
  expect(stored?.trashed_at).not.toBeNull()
  expect(stored?.deleted_at).toBeNull()
})
