import { afterEach, expect, test } from 'vitest'
import { eventually, startTestLibrary } from '@/test/library'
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
