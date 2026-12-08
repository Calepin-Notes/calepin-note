import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import { useViewTitle } from './useViewTitle'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('is "All notes" by default', () => {
  const { result } = withSetup(useViewTitle)

  expect(result.value).toBe('All notes')
})

test('is "Trash" in the trash', () => {
  useNavigationStore().show({ kind: 'trash' })

  const { result } = withSetup(useViewTitle)

  expect(result.value).toBe('Trash')
})

test('is "Conflicts" in the conflicts view', () => {
  useNavigationStore().show({ kind: 'conflicts' })

  const { result } = withSetup(useViewTitle)

  expect(result.value).toBe('Conflicts')
})

test('is the notebook name in a notebook view', () => {
  useNavigationStore().show({ kind: 'notebook', id: inboxId })

  const { result } = withSetup(useViewTitle)

  expect(result.value).toBe('Inbox')
})

test('is empty for an unknown notebook', () => {
  useNavigationStore().view = { kind: 'notebook', id: 'missing' }

  const { result } = withSetup(useViewTitle)

  expect(result.value).toBe('')
})

test('is the hashed tag name in a tag view', async () => {
  const note = await useNotesStore().create(inboxId)
  const tag = await useTagsStore().addToNotes([note.id], 'ideas')
  await eventually(() => expect(useTagsStore().all).toHaveLength(1))
  useNavigationStore().show({ kind: 'tag', id: tag?.id ?? '' })

  const { result } = withSetup(useViewTitle)

  expect(result.value).toBe('#ideas')
})

test('is the status label in a status view', () => {
  useNavigationStore().show({ kind: 'status', status: 'on_hold' })

  const { result } = withSetup(useViewTitle)

  expect(result.value).toBe('On hold')
})

test('follows view changes', () => {
  const { result } = withSetup(useViewTitle)

  useNavigationStore().show({ kind: 'trash' })

  expect(result.value).toBe('Trash')
})
