import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import type { SharedNote } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'
import { ApiError } from '@/api/errors'
import { useLocalDatabase } from '@/db/session'
import { cleanUpLibraryTest, withSetup } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { useSharesStore } from '@/stores/shares'
import { useNoteShare } from './useNoteShare'

const slug = 'AAAAAAAAAAAAAAAAAAAAAA'
const stored: SharedNote = {
  id: 's1',
  user_id: TEST_USER_ID,
  revision: 1,
  sync_seq: 3,
  created_at: '2026-12-10T10:00:00.000Z',
  updated_at: '2026-12-10T10:00:00.000Z',
  deleted_at: null,
  note_id: 'n1',
  public_slug: slug,
  revoked_at: null,
}

beforeEach(async () => {
  vi.restoreAllMocks()
  await startTestLibrary()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await cleanUpLibraryTest()
})

function setup(noteId = 'n1') {
  return withSetup(() => useNoteShare(ref(noteId))).result
}

test('a note without a link has neither link nor path', () => {
  const state = setup()

  expect(state.share.value).toBeNull()
  expect(state.url.value).toBeNull()
  expect(state.path.value).toBeNull()
})

test('builds the full link of a shared note from the origin of the app', async () => {
  await useLocalDatabase().shared_notes.put(stored)
  const state = setup()

  await eventually(() => expect(state.url.value).toBe(`${window.location.origin}/s/${slug}`))
  expect(state.path.value).toBe(`/s/${slug}`)
})

test('desktop: builds the full link on the server, not on the app window', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  await useLocalDatabase().shared_notes.put(stored)
  const state = setup()

  await eventually(() => expect(state.url.value).toBe(`https://notes.example.test/s/${slug}`))
})

test('creates the link through the store', async () => {
  const create = vi.spyOn(useSharesStore(), 'create').mockResolvedValue(stored)
  const state = setup()

  const done = await state.create()

  expect(done).toBe(true)
  expect(create).toHaveBeenCalledWith('n1')
  expect(state.problem.value).toBeNull()
  expect(state.busy.value).toBe(false)
})

test('reports an unreachable server as offline', async () => {
  vi.spyOn(useSharesStore(), 'create').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const state = setup()

  const done = await state.create()

  expect(done).toBe(false)
  expect(state.problem.value).toBe('offline')
})

test('reports a refused revocation as a failure, then forgets it', async () => {
  vi.spyOn(useSharesStore(), 'revoke').mockRejectedValue(new ApiError(500, 'E_UNKNOWN'))
  const state = setup()

  await state.revoke()
  const reported = state.problem.value
  state.reset()

  expect(reported).toBe('failed')
  expect(state.problem.value).toBeNull()
})

test('runs one action at a time', async () => {
  let finish: (share: SharedNote) => void = () => undefined
  const create = vi
    .spyOn(useSharesStore(), 'create')
    .mockImplementation(() => new Promise<SharedNote>((resolve) => (finish = resolve)))
  const state = setup()

  const first = state.create()
  const second = await state.create()
  const busyMeanwhile = state.busy.value
  finish(stored)
  await first

  expect(second).toBe(false)
  expect(busyMeanwhile).toBe(true)
  expect(create).toHaveBeenCalledTimes(1)
})

test('a new attempt clears the previous failure', async () => {
  const create = vi.spyOn(useSharesStore(), 'create').mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  const state = setup()
  await state.create()
  create.mockResolvedValue(stored)

  await state.create()

  expect(state.problem.value).toBeNull()
})
