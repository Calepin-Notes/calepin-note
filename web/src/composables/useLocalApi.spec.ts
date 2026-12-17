import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, withSetup } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import type { LocalApiNative } from '@/helpers/desktop_local_api'
import type { LocalApiRequest } from '@/helpers/local_api_routes'
import { useLibraryStore } from '@/stores/library'
import { useLocalApiStore } from '@/stores/local_api'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useLocalApi } from './useLocalApi'

beforeEach(async () => {
  await startTestLibrary()
  await useNotebooksStore().ensureDefault('Inbox')
  await eventually(() => expect(useNotebooksStore().defaultNotebook).not.toBeNull())
})
afterEach(cleanUpLibraryTest)

/** A native side that hands requests over and records the answers. */
function fakeNative() {
  let handler: ((request: LocalApiRequest) => void) | null = null
  const unlisten = vi.fn()
  const native: LocalApiNative = {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    token: vi.fn(async () => 'token'),
    newToken: vi.fn(async () => 'token-2'),
    listen: vi.fn(async (next) => {
      handler = next
      return unlisten
    }),
    respond: vi.fn(async () => undefined),
  }
  return {
    native,
    unlisten,
    send(request: Partial<LocalApiRequest>) {
      handler?.({ id: 1, method: 'GET', path: '/v1/notebooks', query: '', body: '', ...request })
    },
  }
}

test('answers a request from the local data', async () => {
  const { native, send } = fakeNative()
  withSetup(() => useLocalApi(native))
  await eventually(() => expect(native.listen).toHaveBeenCalled())

  send({ id: 9 })

  await eventually(() => expect(native.respond).toHaveBeenCalled())
  const [id, answer] = vi.mocked(native.respond).mock.calls[0] ?? []
  expect(id).toBe(9)
  expect(answer?.status).toBe(200)
  expect(JSON.parse(answer?.body ?? '{}').notebooks[0].name).toBe('Inbox')
})

test('creates a note a script sends', async () => {
  const { native, send } = fakeNative()
  withSetup(() => useLocalApi(native))
  await eventually(() => expect(native.listen).toHaveBeenCalled())

  send({ method: 'POST', path: '/v1/notes', body: '{"title":"From curl"}' })

  await eventually(() => expect(useLibraryStore().notes.map((note) => note.title)).toEqual(['From curl']))
  expect(vi.mocked(native.respond).mock.calls[0]?.[1].status).toBe(201)
})

test('lists the attachments of a note a script asks for', async () => {
  const { native, send } = fakeNative()
  const note = await useNotesStore().create(useNotebooksStore().defaultNotebook?.id ?? '', {
    title: 'Charts',
  })
  withSetup(() => useLocalApi(native))
  await eventually(() => expect(native.listen).toHaveBeenCalled())

  send({ path: `/v1/notes/${note.id}/attachments` })

  await eventually(() => expect(native.respond).toHaveBeenCalled())
  expect(vi.mocked(native.respond).mock.calls[0]?.[1]).toEqual({ status: 200, body: '{"attachments":[]}' })
})

test('answers 503 while the library is closed', async () => {
  const { native, send } = fakeNative()
  withSetup(() => useLocalApi(native))
  await eventually(() => expect(native.listen).toHaveBeenCalled())
  await useLibraryStore().stop()

  send({})

  await eventually(() =>
    expect(native.respond).toHaveBeenCalledWith(1, {
      status: 503,
      body: '{"error":{"code":"app_unavailable"}}',
    })
  )
})

test('attaches the server once the library is open, and stops it when unmounted', async () => {
  const { native, unlisten } = fakeNative()
  const { wrapper } = withSetup(() => useLocalApi(native))
  await eventually(() => expect(useLocalApiStore().available).toBe(true))

  wrapper.unmount()

  await eventually(() => expect(native.stop).toHaveBeenCalled())
  expect(unlisten).toHaveBeenCalled()
  expect(useLocalApiStore().available).toBe(false)
})

test('does nothing without a native side (web build)', () => {
  withSetup(() => useLocalApi(null))

  expect(useLocalApiStore().available).toBe(false)
})
