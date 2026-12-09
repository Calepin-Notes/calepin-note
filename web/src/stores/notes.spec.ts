import { afterEach, beforeEach, expect, test } from 'vitest'
import { entityFieldLimits } from '@calepin/shared'
import { eventually, startTestLibrary, storedNote } from '@/test/library'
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
    expect(notes.byId.get(note.id)).toMatchObject({ title: 'Hello', excerpt: 'World', pinned: true })
  )
  expect((await storedNote(note.id))?.body).toBe('World')
})

test('saves a draft over the version it was loaded from', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)

  const saved = await notes.saveDraft(note.id, { body: 'Draft' }, { revision: 0, expected: { body: '' } })

  expect(saved).toBe(true)
  expect((await storedNote(note.id))?.body).toBe('Draft')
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

test('ignores a move to a notebook deleted meanwhile', async () => {
  const notes = useNotesStore()
  const notebooks = useNotebooksStore()
  const archive = await notebooks.create({ name: 'Archive', parentId: null })
  const note = await notes.create(inboxId)
  await notebooks.remove(archive.id)

  await notes.moveTo([note.id], archive.id)

  const stored = await useLibraryStore().transact((tx) => tx.get('notes', note.id))
  expect(stored?.notebook_id).toBe(inboxId)
})

test('duplicates a note with its tags', async () => {
  const notes = useNotesStore()
  const tags = useTagsStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { body: 'Body' })
  await tags.addToNotes([note.id], 'idea')
  await eventually(() => expect(tags.tagsOf(note.id)).toHaveLength(1))

  const copy = await notes.duplicate(note.id, () => 'Copy')

  await eventually(() => expect(notes.all).toHaveLength(2))
  expect(notes.byId.get(copy?.id ?? '')).toMatchObject({ title: 'Copy', excerpt: 'Body' })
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

test('restores into the stored default notebook when the given fallback is gone too', async () => {
  const notes = useNotesStore()
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })
  const other = await notebooks.create({ name: 'Other', parentId: null })
  const note = await notes.create(work.id)
  await notes.trash([note.id])
  await notebooks.remove(work.id)
  await notebooks.remove(other.id)

  await notes.restore([note.id], other.id)

  const stored = await useLibraryStore().transact((tx) => tx.get('notes', note.id))
  expect(stored).toMatchObject({ notebook_id: inboxId, trashed_at: null })
})

test('builds the copy title from the stored title and never duplicates a trashed note', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { title: 'Plan' })

  const copy = await notes.duplicate(note.id, (title) => `${title} (copy)`)
  await notes.trash([note.id])
  const none = await notes.duplicate(note.id, (title) => title)

  expect(copy?.title).toBe('Plan (copy)')
  expect(none).toBeNull()
})

test('clamps titles and bodies to the server limits, in edits, drafts and duplicates', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId, { title: 'x'.repeat(1200) })
  await notes.update(note.id, { body: 'b'.repeat(entityFieldLimits.body + 5) })
  const stored = await useLocalDatabase().notes.get(note.id)
  expect(stored?.title).toHaveLength(entityFieldLimits.title)
  expect(stored?.body).toHaveLength(entityFieldLimits.body)

  await notes.saveDraft(
    note.id,
    { title: 'y'.repeat(1500) },
    { revision: 0, expected: { title: stored?.title } }
  )
  const copy = await notes.duplicate(note.id, (title) => `${title} (copy)`)

  expect((await useLocalDatabase().notes.get(note.id))?.title).toBe('y'.repeat(entityFieldLimits.title))
  expect(copy?.title).toHaveLength(entityFieldLimits.title)
  expect(copy?.title.endsWith(' (copy)')).toBe(true)
})

test('keeps a clashing draft as a conflict copy of the note, with its tags', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId, { title: 'Plan' })
  await useTagsStore().addToNotes([note.id], 'work')

  await notes.keepDraftCopy(note.id, { title: 'Plan', body: 'mine' })

  const db = useLocalDatabase()
  const [conflict] = await db.conflicts.toArray()
  expect(conflict?.entity_id).toBe(note.id)
  const copy = await db.notes.get(conflict?.copy_id ?? '')
  expect(copy).toMatchObject({ body: 'mine', notebook_id: inboxId })
  expect(
    await db.note_tags
      .where('note_id')
      .equals(copy?.id ?? '')
      .count()
  ).toBe(1)
  await notes.keepDraftCopy('missing', { title: '', body: 'x' })
  expect(await db.conflicts.count()).toBe(1)
})

test('marks a note written by an agent as read, keeping its date', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  const db = useLocalDatabase()
  await db.notes.update(note.id, { agent_unread: true, updated_at: '2026-01-01T00:00:00.000Z' })
  const outboxBefore = await db.outbox.count()

  await notes.markRead(note.id)

  await eventually(() =>
    expect(notes.byId.get(note.id)).toMatchObject({
      agent_unread: false,
      updated_at: '2026-01-01T00:00:00.000Z',
    })
  )
  expect(await db.outbox.count()).toBe(outboxBefore + 1)
})

test('writes nothing when marking a read note as read', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  const db = useLocalDatabase()
  const outboxBefore = await db.outbox.count()

  await notes.markRead(note.id)
  await notes.markRead('missing')

  expect(await db.outbox.count()).toBe(outboxBefore)
})
