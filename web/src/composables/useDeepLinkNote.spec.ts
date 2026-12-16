import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, withSetup } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { TEST_USER_ID } from '@/db/test_database'
import { DEEP_LINK_NOTE_EVENT } from '@/helpers/desktop_deep_link'
import type { NativeListen } from '@/helpers/desktop_tray'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useDeepLinkNote, type DeepLinkNative } from './useDeepLinkNote'

const route = { name: 'home' as string }
const push = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push }),
}))

beforeEach(async () => {
  await startTestLibrary()
  route.name = 'home'
  push.mockClear()
})
afterEach(cleanUpLibraryTest)

/** A native side holding at most one waiting note id, and its event. */
function fakeNative(waiting: string | null = null) {
  const handlers = new Map<string, () => void>()
  const unlisten = vi.fn()
  let pending = waiting
  const listen: NativeListen = async (event, handler) => {
    handlers.set(event, handler)
    return unlisten
  }
  const native: DeepLinkNative = {
    listen,
    take: vi.fn(async () => {
      const id = pending
      pending = null
      return id
    }),
  }
  return {
    native,
    unlisten,
    /** A link arrives while the app runs. */
    arrive(id: string) {
      pending = id
      handlers.get(DEEP_LINK_NOTE_EVENT)?.()
    },
  }
}

test('opens the note of the link that started the app', async () => {
  const { native } = fakeNative('note-1')

  withSetup(() => useDeepLinkNote(native))

  await eventually(() => expect(useNavigationStore().openNoteId).toBe('note-1'))
})

test('waits for the local library before taking the link', async () => {
  const library = useLibraryStore()
  await library.stop()
  const { native } = fakeNative('note-1')
  withSetup(() => useDeepLinkNote(native))
  expect(native.take).not.toHaveBeenCalled()

  await library.start(TEST_USER_ID)

  await eventually(() => expect(useNavigationStore().openNoteId).toBe('note-1'))
})

test('opens the note of a link that arrives while the app runs', async () => {
  const fake = fakeNative()
  withSetup(() => useDeepLinkNote(fake.native))
  await Promise.resolve()

  fake.arrive('note-2')

  await eventually(() => expect(useNavigationStore().openNoteId).toBe('note-2'))
  expect(push).not.toHaveBeenCalled()
})

test('goes back to the notes screen from another page', async () => {
  route.name = 'settings'
  const fake = fakeNative()
  withSetup(() => useDeepLinkNote(fake.native))
  await Promise.resolve()

  fake.arrive('note-3')

  await eventually(() => expect(push).toHaveBeenCalledWith({ name: 'home' }))
  expect(useNavigationStore().openNoteId).toBe('note-3')
})

test('opens nothing for an id the native side should never send', async () => {
  const { native } = fakeNative('../settings')

  withSetup(() => useDeepLinkNote(native))

  await eventually(() => expect(native.take).toHaveBeenCalled())
  expect(useNavigationStore().openNoteId).toBeNull()
  expect(push).not.toHaveBeenCalled()
})

test('stops listening when the layout goes away', async () => {
  const fake = fakeNative()
  const { wrapper } = withSetup(() => useDeepLinkNote(fake.native))
  await Promise.resolve()

  wrapper.unmount()

  expect(fake.unlisten).toHaveBeenCalledOnce()
})

test('does nothing in the web app', () => {
  expect(() => withSetup(() => useDeepLinkNote(null)).wrapper.unmount()).not.toThrow()
})
