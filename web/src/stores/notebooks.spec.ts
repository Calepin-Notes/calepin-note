import { afterEach, expect, test } from 'vitest'
import { eventually, startTestLibrary } from '@/test/library'
import { useLocalDatabase } from '@/db/session'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'

afterEach(() => useLibraryStore().stop())

test('creates the default notebook once', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()

  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.all).toHaveLength(1))
  await notebooks.ensureDefault('Inbox')

  expect(notebooks.all).toHaveLength(1)
  expect(notebooks.defaultNotebook?.name).toBe('Inbox')
})

test('creates nested notebooks at the end of their siblings', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()

  const parent = await notebooks.create({ name: ' Work ', parentId: null })
  await eventually(() => expect(notebooks.all).toHaveLength(1))
  const child = await notebooks.create({ name: 'Projects', parentId: parent.id, icon: 'code' })
  const sibling = await notebooks.create({ name: 'Ideas', parentId: null })

  await eventually(() => expect(notebooks.all).toHaveLength(3))
  expect(parent.name).toBe('Work')
  expect(child).toMatchObject({ parent_id: parent.id, icon: 'code' })
  expect(sibling.position).toBeGreaterThan(parent.position)
})

test('renames, moves and changes the default notebook', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  const work = await notebooks.create({ name: 'Work', parentId: null })
  await eventually(() => expect(notebooks.all).toHaveLength(2))

  await notebooks.update(work.id, { name: 'Job', icon: 'briefcase' })
  await notebooks.makeDefault(work.id)
  await notebooks.move(work.id, { parentId: null, position: 0 })

  await eventually(() =>
    expect(notebooks.byId.get(work.id)).toMatchObject({
      name: 'Job',
      icon: 'briefcase',
      position: 0,
      is_default: true,
    })
  )
  expect(notebooks.defaultNotebook?.id).toBe(work.id)
  expect(notebooks.all.filter((n) => n.is_default)).toHaveLength(1)
})

test('removing a notebook trashes its notes and keeps the default one', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const notes = useNotesStore()
  await notebooks.ensureDefault('Inbox')
  const work = await notebooks.create({ name: 'Work', parentId: null })
  const note = await notes.create(work.id)
  await eventually(() => expect(notes.all).toHaveLength(1))

  await notebooks.remove(work.id)
  await eventually(() => expect(notebooks.all).toHaveLength(1))
  await notebooks.remove(notebooks.defaultNotebook?.id ?? '')

  expect(notebooks.all).toHaveLength(1)
  expect(notes.byId.get(note.id)?.trashed_at).not.toBeNull()
  expect(notebooks.noteCounts.get(work.id)).toBeUndefined()
})

test('moves a notebook under a new parent through update, never into itself', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })
  const home = await notebooks.create({ name: 'Home', parentId: null })
  const sub = await notebooks.create({ name: 'Sub', parentId: work.id })

  await notebooks.update(work.id, { parentId: sub.id })
  await notebooks.update(home.id, { parentId: work.id })

  await eventually(() => expect(notebooks.byId.get(home.id)?.parent_id).toBe(work.id))
  expect(notebooks.byId.get(work.id)?.parent_id).toBeNull()
  expect(notebooks.byId.get(home.id)?.position).toBeGreaterThan(sub.position)
})

test('refuses a drag-and-drop move that would create a cycle', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const a = await notebooks.create({ name: 'A', parentId: null })
  const b = await notebooks.create({ name: 'B', parentId: a.id })

  await notebooks.move(a.id, { parentId: b.id, position: 1 })

  await eventually(() => expect(notebooks.all).toHaveLength(2))
  expect(notebooks.byId.get(a.id)?.parent_id).toBeNull()
  expect(notebooks.byId.get(b.id)?.parent_id).toBe(a.id)
})

test('never leaves the account without a default notebook', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  const gone = await notebooks.create({ name: 'Gone', parentId: null })
  await notebooks.remove(gone.id)

  await notebooks.makeDefault(gone.id)

  const stored = await useLibraryStore().transact((tx) => tx.all('notebooks'))
  expect(stored.filter((notebook) => notebook.is_default).map((notebook) => notebook.name)).toEqual(['Inbox'])
})

test('creates a subnotebook at the top level when its parent was deleted meanwhile', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const parent = await notebooks.create({ name: 'Parent', parentId: null })
  await notebooks.remove(parent.id)

  const child = await notebooks.create({ name: 'Child', parentId: parent.id })

  expect(child.parent_id).toBeNull()
})

test('refuses to move a notebook under one deleted meanwhile', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const moved = await notebooks.create({ name: 'Moved', parentId: null })
  const gone = await notebooks.create({ name: 'Gone', parentId: null })
  await notebooks.remove(gone.id)

  await notebooks.update(moved.id, { parentId: gone.id })
  await notebooks.move(moved.id, { parentId: gone.id, position: 1 })

  const stored = await useLibraryStore().transact((tx) => tx.get('notebooks', moved.id))
  expect(stored?.parent_id).toBeNull()
})

test('applies the sibling renumbering of a drop', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const a = await notebooks.create({ name: 'A', parentId: null })
  const b = await notebooks.create({ name: 'B', parentId: null })

  await notebooks.move(b.id, { parentId: null, position: 1, renumbered: [{ id: a.id, position: 2 }] })

  const stored = await useLibraryStore().transact((tx) => tx.all('notebooks'))
  expect(stored.toSorted((x, y) => x.position - y.position).map((n) => n.name)).toEqual(['B', 'A'])
})

test('clamps notebook names to the server limit', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()

  const created = await notebooks.create({ name: 'n'.repeat(250), parentId: null })
  expect(created.name).toHaveLength(200)
  await notebooks.update(created.id, { name: `  ${'m'.repeat(300)}` })

  await eventually(() => expect(notebooks.byId.get(created.id)?.name).toBe('m'.repeat(200)))
})

test('moves a notebook one step among its siblings and queues the change', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const first = await notebooks.create({ name: 'First', parentId: null })
  const second = await notebooks.create({ name: 'Second', parentId: null })
  await eventually(() => expect(notebooks.all).toHaveLength(2))
  const outboxBefore = await useLocalDatabase().outbox.count()

  const moved = await notebooks.moveStep(second.id, -1)

  expect(moved).toBe(true)
  await eventually(() =>
    expect(notebooks.byId.get(second.id)?.position).toBeLessThan(notebooks.byId.get(first.id)?.position ?? 0)
  )
  expect(await useLocalDatabase().outbox.count()).toBe(outboxBefore + 1)
})

test('does not move the first notebook up nor write anything', async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const first = await notebooks.create({ name: 'First', parentId: null })
  await notebooks.create({ name: 'Second', parentId: null })
  await eventually(() => expect(notebooks.all).toHaveLength(2))
  const outboxBefore = await useLocalDatabase().outbox.count()

  const moved = await notebooks.moveStep(first.id, -1)

  expect(moved).toBe(false)
  expect(await useLocalDatabase().outbox.count()).toBe(outboxBefore)
})
