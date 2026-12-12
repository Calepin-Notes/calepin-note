import { afterEach, expect, test, vi } from 'vitest'
import { expectedUserHeader } from '@calepin/shared'
import { ApiError } from './errors'
import { sharesApi } from './shares'

function mockFetch(body: unknown, status = 200) {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(new Response(status === 204 ? null : JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestOf(fetchMock: ReturnType<typeof mockFetch>) {
  const init = fetchMock.mock.calls[0]?.[1] as RequestInit
  return {
    url: fetchMock.mock.calls[0]?.[0],
    method: init.method,
    headers: init.headers as Record<string, string>,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

const share = {
  id: 's1',
  user_id: 'u1',
  revision: 1,
  sync_seq: 3,
  created_at: '2026-12-10T10:00:00.000Z',
  updated_at: '2026-12-10T10:00:00.000Z',
  deleted_at: null,
  note_id: 'n1',
  public_slug: 'AAAAAAAAAAAAAAAAAAAAAA',
  revoked_at: null,
}

test('creates the public link of a note for the expected user, with the CSRF header', async () => {
  document.cookie = 'XSRF-TOKEN=token'
  const fetchMock = mockFetch({ share }, 201)

  expect(await sharesApi.create('n1', 'u1')).toEqual(share)
  expect(requestOf(fetchMock)).toMatchObject({
    url: '/api/notes/n1/share',
    method: 'POST',
    headers: { [expectedUserHeader]: 'u1', 'X-XSRF-TOKEN': 'token' },
  })
})

test('returns the existing link when the note was already shared', async () => {
  mockFetch({ share }, 200)

  expect(await sharesApi.create('n1', 'u1')).toEqual(share)
})

test('revokes the public link of a note', async () => {
  const fetchMock = mockFetch(null, 204)

  await sharesApi.revoke('n1', 'u1')

  expect(requestOf(fetchMock)).toMatchObject({
    url: '/api/notes/n1/share',
    method: 'DELETE',
    headers: { [expectedUserHeader]: 'u1' },
  })
})

test('reads a public note without naming any user', async () => {
  const note = { title: 'T', body: 'B', updated_at: '2026-12-10T10:00:00.000Z' }
  const fetchMock = mockFetch({ note })

  expect(await sharesApi.publicNote('AAAAAAAAAAAAAAAAAAAAAA')).toEqual(note)
  expect(requestOf(fetchMock).url).toBe('/api/shared/AAAAAAAAAAAAAAAAAAAAAA')
  expect(requestOf(fetchMock).headers).not.toHaveProperty(expectedUserHeader)
})

test('a missing public note raises the share error code', async () => {
  mockFetch({ message: 'Not found', code: 'E_SHARED_NOTE_NOT_FOUND' }, 404)

  const error = await sharesApi.publicNote('AAAAAAAAAAAAAAAAAAAAAA').catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).status).toBe(404)
  expect((error as ApiError).code).toBe('E_SHARED_NOTE_NOT_FOUND')
})
