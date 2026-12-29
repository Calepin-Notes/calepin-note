import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox } from '@/test/components'
import { eventually, storedNote } from '@/test/library'
import { noticeOf } from '@/test/notices'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotesStore } from './notes'
import { useTrashStore } from './trash'

/** Ids in the order of the list. */
let ids: string[]

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  const notes = useNotesStore()
  for (const title of ['A', 'B', 'C']) await notes.create(inboxId, { title })
  const navigation = useNavigationStore()
  await eventually(() => expect(navigation.visibleNotes).toHaveLength(3))
  ids = navigation.visibleNotes.map((note) => note.id)
})
afterEach(cleanUpLibraryTest)

const idAt = (index: number) => ids[index] ?? ''
const trashNotice = () => noticeOf('trash')
const undo = () => trashNotice()?.action?.run()

test('opens the next note in place of the trashed one', async () => {
  const navigation = useNavigationStore()
  navigation.openNoteId = idAt(1)

  await useTrashStore().trash([idAt(1)])

  expect((await storedNote(idAt(1)))?.trashed_at).not.toBeNull()
  expect(navigation.openNoteId).toBe(idAt(2))
})

test('opens nothing when no note is left', async () => {
  const navigation = useNavigationStore()
  navigation.openNoteId = idAt(1)

  await useTrashStore().trash(ids)

  expect(navigation.openNoteId).toBeNull()
})

test('keeps a note open that is not trashed', async () => {
  const navigation = useNavigationStore()
  navigation.openNoteId = idAt(0)

  await useTrashStore().trash([idAt(2)])

  expect(navigation.openNoteId).toBe(idAt(0))
})

test('keeps the trashed note open in a window of its own', async () => {
  const navigation = useNavigationStore()
  const trash = useTrashStore()
  navigation.openNoteId = idAt(1)
  trash.keepsNoteOpen = true

  await trash.trash([idAt(1)])

  expect(navigation.openNoteId).toBe(idAt(1))
})

test('saves the open draft before the note goes to the trash', async () => {
  const order: string[] = []
  useLibraryStore().onBeforeStop(async () => {
    order.push((await storedNote(idAt(0)))?.trashed_at ? 'after' : 'before')
  })

  await useTrashStore().trash([idAt(0)])

  expect(order).toEqual(['before'])
})

test('undo restores every note and opens again the one that was open', async () => {
  const navigation = useNavigationStore()
  const trash = useTrashStore()
  navigation.openNoteId = idAt(0)
  await trash.trash([idAt(0), idAt(1)])

  await undo()

  expect((await storedNote(idAt(0)))?.trashed_at).toBeNull()
  expect((await storedNote(idAt(1)))?.trashed_at).toBeNull()
  expect(navigation.openNoteId).toBe(idAt(0))
})

test('undo leaves the open note alone when none of the trashed ones was open', async () => {
  const navigation = useNavigationStore()
  const trash = useTrashStore()
  navigation.openNoteId = idAt(0)
  await trash.trash([idAt(1)])

  await undo()

  expect(navigation.openNoteId).toBe(idAt(0))
})

test('the notice counts the notes and offers to undo', async () => {
  await useTrashStore().trash([idAt(0)])
  expect(trashNotice()).toMatchObject({ text: 'Note moved to trash', action: { label: 'Undo' } })

  await useTrashStore().trash([idAt(1), idAt(2)])

  expect(trashNotice()?.text).toBe('2 notes moved to trash')
})

test('nothing to trash: no notice', async () => {
  const trash = useTrashStore()

  await trash.trash([])

  expect(trashNotice()).toBeUndefined()
})

test('signing out drops the notice', async () => {
  const trash = useTrashStore()
  await trash.trash([idAt(0)])

  await useLibraryStore().stop()

  await eventually(() => expect(trashNotice()).toBeUndefined())
})
