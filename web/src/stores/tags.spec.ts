import { afterEach, beforeEach, expect, test } from 'vitest'
import { pastelTokens } from '@calepin/shared/brand'
import { eventually, startTestLibrary } from '@/test/library'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'
import { useTagsStore } from './tags'

let noteIds: string[]

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  const notes = useNotesStore()
  const id = notebooks.defaultNotebook?.id ?? ''
  noteIds = [(await notes.create(id)).id, (await notes.create(id)).id]
})
afterEach(() => useLibraryStore().stop())

test('creates a tag with a pastel and reuses it case-insensitively', async () => {
  const tags = useTagsStore()

  const tag = await tags.addToNotes([noteIds[0] ?? ''], '  Big   idea ')
  await eventually(() => expect(tags.all).toHaveLength(1))
  await tags.addToNotes(noteIds, 'big IDEA')

  await eventually(() => expect(tags.tagsOf(noteIds[1] ?? '')).toHaveLength(1))
  expect(tags.all).toHaveLength(1)
  expect(tag?.name).toBe('Big idea')
  expect(pastelTokens).toContain(tag?.color)
  expect(useLibraryStore().noteTags).toHaveLength(2)
})

test('ignores blank names', async () => {
  const tags = useTagsStore()

  expect(await tags.addToNotes(noteIds, '   ')).toBeNull()
})

test('removes a tag from a note', async () => {
  const tags = useTagsStore()
  const tag = await tags.addToNotes(noteIds, 'idea')
  await eventually(() => expect(useLibraryStore().noteTags).toHaveLength(2))

  await tags.removeFromNote(noteIds[0] ?? '', tag?.id ?? '')

  await eventually(() => expect(tags.tagsOf(noteIds[0] ?? '')).toEqual([]))
  expect(tags.tagsOf(noteIds[1] ?? '')).toHaveLength(1)
})

test('renames unless the name is taken', async () => {
  const tags = useTagsStore()
  const idea = await tags.addToNotes(noteIds, 'idea')
  await tags.addToNotes(noteIds, 'todo')
  await eventually(() => expect(tags.all).toHaveLength(2))

  expect(await tags.rename(idea?.id ?? '', 'TODO')).toBe(false)
  expect(await tags.rename(idea?.id ?? '', 'Ideas')).toBe(true)

  await eventually(() => expect(tags.all.map((t) => t.name)).toEqual(['Ideas', 'todo']))
})

test('deletes a tag and its links', async () => {
  const tags = useTagsStore()
  const idea = await tags.addToNotes(noteIds, 'idea')
  await eventually(() => expect(tags.all).toHaveLength(1))

  await tags.remove(idea?.id ?? '')

  await eventually(() => expect(tags.all).toEqual([]))
  expect(useLibraryStore().noteTags).toEqual([])
})

test('never links a tag to a note deleted meanwhile', async () => {
  const tags = useTagsStore()
  await useNotesStore().trash([noteIds[0] ?? ''])
  await useNotesStore().deleteForever([noteIds[0] ?? ''])

  await tags.addToNotes(noteIds, 'late')

  await eventually(() => expect(tags.tagsOf(noteIds[1] ?? '').map((tag) => tag.name)).toEqual(['late']))
  const links = await useLibraryStore().transact((tx) => tx.all('note_tags'))
  expect(links.map((link) => link.note_id)).toEqual([noteIds[1]])
})

test('clamps tag names to the server limit', async () => {
  const tags = useTagsStore()

  const tag = await tags.addToNotes([noteIds[0] ?? ''], 'n'.repeat(150))
  await tags.rename(tag?.id ?? '', `${'r'.repeat(99)} more`)

  await eventually(() => expect(tags.byId.get(tag?.id ?? '')?.name).toBe('r'.repeat(99)))
})
