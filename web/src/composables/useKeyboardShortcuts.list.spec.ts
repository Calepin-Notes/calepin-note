import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

let noteId: string

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  noteId = (await useNotesStore().create(inboxId)).id
  await eventually(() => expect(useNotesStore().byId.has(noteId)).toBe(true))
})
afterEach(async () => {
  vi.restoreAllMocks()
  await cleanUpLibraryTest()
})

function pressCtrlD(target: EventTarget = window): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

/** Lets a write that might have started reach the live data. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 50))
}

test('Ctrl+D duplicates the open note', async () => {
  useNavigationStore().openNoteId = noteId
  withSetup(useKeyboardShortcuts)

  const event = pressCtrlD()

  expect(event.defaultPrevented).toBe(true)
  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
})

test('Cmd+D duplicates the open note on Apple platforms', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)')
  useNavigationStore().openNoteId = noteId
  withSetup(useKeyboardShortcuts)

  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', metaKey: true }))

  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
})

test('is ignored while typing in an input', async () => {
  useNavigationStore().openNoteId = noteId
  withSetup(useKeyboardShortcuts)
  const input = document.createElement('input')
  document.body.append(input)

  const event = pressCtrlD(input)
  await settle()

  expect(event.defaultPrevented).toBe(false)
  expect(useNotesStore().all).toHaveLength(1)
  input.remove()
})

test('is ignored without an open note', async () => {
  withSetup(useKeyboardShortcuts)

  const event = pressCtrlD()
  await settle()

  expect(event.defaultPrevented).toBe(false)
  expect(useNotesStore().all).toHaveLength(1)
})

test('ignores D without modifier', async () => {
  useNavigationStore().openNoteId = noteId
  withSetup(useKeyboardShortcuts)

  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }))
  await settle()

  expect(useNotesStore().all).toHaveLength(1)
})

test('stops listening once unmounted', async () => {
  useNavigationStore().openNoteId = noteId
  const { wrapper } = withSetup(useKeyboardShortcuts)
  wrapper.unmount()

  pressCtrlD()
  await settle()

  expect(useNotesStore().all).toHaveLength(1)
})

test('is ignored while a dialog is open', async () => {
  useNavigationStore().openNoteId = noteId
  withSetup(useKeyboardShortcuts)
  const dialog = document.createElement('dialog')
  dialog.setAttribute('open', '')
  document.body.append(dialog)

  const event = pressCtrlD()
  await settle()

  expect(event.defaultPrevented).toBe(false)
  expect(useNotesStore().all).toHaveLength(1)
  dialog.remove()
})

test('is ignored when pressed inside a dialog', async () => {
  useNavigationStore().openNoteId = noteId
  withSetup(useKeyboardShortcuts)
  const dialog = document.createElement('dialog')
  const button = document.createElement('button')
  dialog.append(button)
  document.body.append(dialog)

  const event = pressCtrlD(button)
  await settle()

  expect(event.defaultPrevented).toBe(false)
  expect(useNotesStore().all).toHaveLength(1)
  dialog.remove()
})
