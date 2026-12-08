import { afterEach, beforeEach, expect, test } from 'vitest'
import { eventually, startTestLibrary } from '@/test/library'
import { useLocalDatabase } from '@/db/session'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'
import { useTagsStore } from './tags'

let inboxId: string

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
})
afterEach(() => useLibraryStore().stop())

test('creates and edits a note', async () => {
  const notes = useNotesStore()

  const note = await notes.create(inboxId)
  await notes.update(note.id, { title: 'Hello', pinned: true })
  await notes.update(note.id, { body: 'World' })

  await eventually(() =>
    expect(notes.byId.get(note.id)).toMatchObject({ title: 'Hello', body: 'World', pinned: true })
  )
})

test('saves a draft over the version it was loaded from', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)

  const saved = await notes.saveDraft(note.id, { body: 'Draft' }, { revision: 0, expected: { body: '' } })

  expect(saved).toBe(true)
  await eventually(() => expect(notes.byId.get(note.id)?.body).toBe('Draft'))
})

test('refuses a draft when the server replaced the note meanwhile', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await useLocalDatabase().notes.update(note.id, { revision: 4, body: 'From the server' })

  const saved = await notes.saveDraft(
    note.id,
    { body: 'Stale draft' },
    { revision: 0, expected: { body: '' } }
  )

  expect(saved).toBe(false)
  expect((await useLocalDatabase().notes.get(note.id))?.body).toBe('From the server')
})

test('creates a note under a given id and title in one write', async () => {
  const notes = useNotesStore()
  const outboxBefore = await useLocalDatabase().outbox.count()

  const note = await notes.create(inboxId, { id: 'chosen-id', title: 'Shopping' })

  expect(note).toMatchObject({ id: 'chosen-id', title: 'Shopping' })
  await eventually(() => expect(notes.byId.get('chosen-id')?.title).toBe('Shopping'))
  expect(await useLocalDatabase().outbox.count()).toBe(outboxBefore + 1)
})

test('applies bulk status and move', async () => {
  const notes = useNotesStore()
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  const a = await notes.create(inboxId)
  const b = await notes.create(inboxId)

  await notes.setStatus([a.id, b.id], 'active')
  await notes.moveTo([a.id, b.id], work.id)

  await eventually(() =>
    expect(notes.all.map((n) => [n.status, n.notebook_id])).toEqual([
      ['active', work.id],
      ['active', work.id],
    ])
  )
})

test('duplicates a note with its tags', async () => {
  const notes = useNotesStore()
  const tags = useTagsStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { body: 'Body' })
  await tags.addToNotes([note.id], 'idea')
  await eventually(() => expect(tags.tagsOf(note.id)).toHaveLength(1))

  const copy = await notes.duplicate(note.id, 'Copy')

  await eventually(() => expect(notes.all).toHaveLength(2))
  expect(notes.byId.get(copy?.id ?? '')).toMatchObject({ title: 'Copy', body: 'Body' })
  expect(tags.tagsOf(copy?.id ?? '').map((t) => t.name)).toEqual(['idea'])
})

test('trashes, restores and deletes forever', async () => {
  const notes = useNotesStore()
  const a = await notes.create(inboxId)
  const b = await notes.create(inboxId)

  await notes.trash([a.id, b.id])
  await eventually(() => expect(notes.trashed).toHaveLength(2))
  await notes.restore([a.id], inboxId)
  await eventually(() => expect(notes.trashed).toHaveLength(1))
  await notes.deleteForever([a.id, b.id])

  await eventually(() => expect(notes.all.map((n) => n.id)).toEqual([a.id]))
})
