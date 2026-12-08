import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from './errors'
import { notesApi } from './notes'

function mockFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function headersOf(fetchMock: ReturnType<typeof mockFetch>): Record<string, string> {
  return (fetchMock.mock.calls[0]?.[1] as RequestInit).headers as Record<string, string>
}

afterEach(() => vi.unstubAllGlobals())

const summary = {
  id: 'r1',
  note_id: 'n1',
  revision: 1,
  title: 'T',
  author: 'user',
  created_at: '2026-12-08T10:00:00.000Z',
  body_length: 1,
}

const revision = {
  id: 'r1',
  note_id: 'n1',
  revision: 1,
  title: 'T',
  body: 'B',
  author: 'user',
  created_at: '2026-12-08T10:00:00.000Z',
}

test('lists the revisions of a note for the expected user', async () => {
  const fetchMock = mockFetch({ revisions: [summary] })

  expect(await notesApi.revisions('n1', 'u1')).toEqual([summary])
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/notes/n1/revisions')
  expect(headersOf(fetchMock)['X-Expected-User']).toBe('u1')
})

test('fetches one revision with its body', async () => {
  const fetchMock = mockFetch({ revision })

  expect(await notesApi.revision('n1', 'r1', 'u1')).toEqual(revision)
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/notes/n1/revisions/r1')
  expect(headersOf(fetchMock)['X-Expected-User']).toBe('u1')
})

test('restores a revision and returns the note', async () => {
  const fetchMock = mockFetch({ note: { id: 'n1', title: 'T' } })

  expect(await notesApi.restoreRevision('n1', 'r1', 'u1')).toEqual({ id: 'n1', title: 'T' })
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/notes/n1/revisions/r1/restore')
  expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('POST')
  expect(headersOf(fetchMock)['X-Expected-User']).toBe('u1')
})

test('raises the error code of an unknown note', async () => {
  mockFetch({ message: 'Not found', code: 'E_NOTE_NOT_FOUND' }, 404)

  await expect(notesApi.revisions('n1', 'u1')).rejects.toEqual(new ApiError(404, 'E_NOTE_NOT_FOUND'))
})
