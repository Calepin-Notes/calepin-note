import { afterEach, expect, test, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import type { PublicSharedNote } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { sharesApi } from '@/api/shares'
import { usePublicSharedNote } from './usePublicSharedNote'

const slug = 'AAAAAAAAAAAAAAAAAAAAAA'
const note: PublicSharedNote = { title: 'Plan', body: '# Hello', updated_at: '2026-12-10T10:00:00.000Z' }
const scopes: ReturnType<typeof effectScope>[] = []

function setup(value: string | null = slug) {
  const scope = effectScope()
  scopes.push(scope)
  const source = ref<string | null>(value)
  const result = scope.run(() => usePublicSharedNote(source))
  if (!result) throw new Error('no scope')
  return { ...result, slug: source }
}

afterEach(() => {
  scopes.splice(0).map((scope) => scope.stop())
  vi.restoreAllMocks()
})

test('loads the note of the link at once', async () => {
  const fetchNote = vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)
  const shared = setup()
  const first = shared.state.value

  await vi.waitFor(() => expect(shared.state.value).toBe('ready'))

  expect(first).toBe('loading')
  expect(shared.note.value).toEqual(note)
  expect(fetchNote).toHaveBeenCalledWith(slug)
})

test('a malformed slug is not found, without asking the server', () => {
  const fetchNote = vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)

  const shared = setup(null)

  expect(shared.state.value).toBe('notFound')
  expect(shared.note.value).toBeNull()
  expect(fetchNote).not.toHaveBeenCalled()
})

test('an unknown or revoked link is not found', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockRejectedValue(new ApiError(404, 'E_SHARED_NOTE_NOT_FOUND'))
  const shared = setup()

  await vi.waitFor(() => expect(shared.state.value).toBe('notFound'))

  expect(shared.note.value).toBeNull()
})

test('a network failure can be tried again', async () => {
  const fetchNote = vi.spyOn(sharesApi, 'publicNote').mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  const shared = setup()
  await vi.waitFor(() => expect(shared.state.value).toBe('network'))
  fetchNote.mockResolvedValue(note)

  await shared.load()

  expect(shared.state.value).toBe('ready')
  expect(shared.note.value).toEqual(note)
})

test('loads again when the link changes, forgetting the previous note', async () => {
  const other = { ...note, title: 'Other' }
  vi.spyOn(sharesApi, 'publicNote').mockImplementation(async (asked) => (asked === slug ? note : other))
  const shared = setup()
  await vi.waitFor(() => expect(shared.note.value?.title).toBe('Plan'))

  shared.slug.value = 'BBBBBBBBBBBBBBBBBBBBBB'

  await vi.waitFor(() => expect(shared.note.value?.title).toBe('Other'))
})

test('a slow answer for a previous link never replaces the current one', async () => {
  let answerFirst: (value: PublicSharedNote) => void = () => undefined
  vi.spyOn(sharesApi, 'publicNote').mockImplementation((asked) =>
    asked === slug
      ? new Promise((resolve) => (answerFirst = resolve))
      : Promise.resolve({ ...note, title: 'Other' })
  )
  const shared = setup()

  shared.slug.value = 'BBBBBBBBBBBBBBBBBBBBBB'
  await vi.waitFor(() => expect(shared.note.value?.title).toBe('Other'))
  answerFirst(note)
  await Promise.resolve()

  expect(shared.note.value?.title).toBe('Other')
})
