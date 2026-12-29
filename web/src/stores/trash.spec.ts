import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox } from '@/test/components'
import { eventually, storedNote } from '@/test/library'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotesStore } from './notes'
import { trashNoticeMs, useTrashStore } from './trash'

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
afterEach(async () => {
  vi.useRealTimers()
  await cleanUpLibraryTest()
})

const idAt = (index: number) => ids[index] ?? ''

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

  await trash.undo()

  expect((await storedNote(idAt(0)))?.trashed_at).toBeNull()
  expect((await storedNote(idAt(1)))?.trashed_at).toBeNull()
  expect(navigation.openNoteId).toBe(idAt(0))
  expect(trash.notice).toBeNull()
})

test('undo leaves the open note alone when none of the trashed ones was open', async () => {
  const navigation = useNavigationStore()
  const trash = useTrashStore()
  navigation.openNoteId = idAt(0)
  await trash.trash([idAt(1)])

  await trash.undo()

  expect(navigation.openNoteId).toBe(idAt(0))
})

test('the notice goes after its delay, but not while the user is on it', async () => {
  const trash = useTrashStore()
  await trash.trash([idAt(0)])
  vi.useFakeTimers()

  trash.holdNotice()
  vi.advanceTimersByTime(trashNoticeMs * 2)
  expect(trash.notice?.ids).toEqual([idAt(0)])

  trash.releaseNotice()
  vi.advanceTimersByTime(trashNoticeMs)
  expect(trash.notice).toBeNull()
})

test('nothing to trash: no notice', async () => {
  const trash = useTrashStore()

  await trash.trash([])

  expect(trash.notice).toBeNull()
})

test('signing out drops the notice', async () => {
  const trash = useTrashStore()
  await trash.trash([idAt(0)])

  await useLibraryStore().stop()

  await eventually(() => expect(trash.notice).toBeNull())
})
