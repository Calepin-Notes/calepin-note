import { expect, test } from 'vitest'
import type { SharedNote } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import {
  ShareUnavailableError,
  activeSharesByNote,
  canShareNote,
  isActiveShare,
  publicNoteProblemOf,
  revokedShare,
  shareProblemOf,
  slugFromRoute,
} from './shared_notes'

function share(changes: Partial<SharedNote> = {}): SharedNote {
  return {
    id: 's1',
    user_id: 'u1',
    revision: 1,
    sync_seq: 1,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
    note_id: 'n1',
    public_slug: 'AAAAAAAAAAAAAAAAAAAAAA',
    revoked_at: null,
    ...changes,
  }
}

test('a link is active until it is revoked or deleted', () => {
  expect(isActiveShare(share())).toBe(true)
  expect(isActiveShare(share({ revoked_at: '2026-12-10T11:00:00.000Z' }))).toBe(false)
  expect(isActiveShare(share({ deleted_at: '2026-12-10T11:00:00.000Z' }))).toBe(false)
})

test('maps each shared note to its active link, leaving revoked ones out', () => {
  const revoked = share({ id: 's0', revoked_at: '2026-12-10T09:00:00.000Z' })
  const active = share({ id: 's1' })
  const other = share({ id: 's2', note_id: 'n2', revoked_at: '2026-12-10T09:00:00.000Z' })

  const byNote = activeSharesByNote([revoked, active, other])

  expect([...byNote]).toEqual([['n1', active]])
})

test('keeps the newest of two active links of a note', () => {
  const older = share({ id: 's1', created_at: '2026-12-10T10:00:00.000Z' })
  const newer = share({ id: 's2', created_at: '2026-12-10T12:00:00.000Z' })

  expect(activeSharesByNote([newer, older]).get('n1')).toEqual(newer)
})

test('no link gives an empty map', () => {
  expect(activeSharesByNote([]).size).toBe(0)
})

test('marks a link as revoked without touching the rest', () => {
  const now = '2026-12-11T08:00:00.000Z'

  expect(revokedShare(share(), now)).toEqual(share({ revoked_at: now, updated_at: now }))
})

test('only a stored note outside the trash can be shared', () => {
  expect(canShareNote({ trashed_at: null, deleted_at: null })).toBe(true)
  expect(canShareNote({ trashed_at: '2026-12-10T10:00:00.000Z', deleted_at: null })).toBe(false)
  expect(canShareNote({ trashed_at: null, deleted_at: '2026-12-10T10:00:00.000Z' })).toBe(false)
  expect(canShareNote(null)).toBe(false)
  expect(canShareNote(undefined)).toBe(false)
})

test('a request that never reached the server is an offline problem', () => {
  expect(shareProblemOf(new ApiError(0, 'E_NETWORK'))).toBe('offline')
  expect(shareProblemOf(new TypeError('boom'))).toBe('offline')
})

test('an error answered by the server is a failure', () => {
  expect(shareProblemOf(new ApiError(404, 'E_NOTE_NOT_FOUND'))).toBe('failed')
  expect(shareProblemOf(new ApiError(500, 'E_UNKNOWN'))).toBe('failed')
})

test('the unavailable error names its own problem', () => {
  expect(shareProblemOf(new ShareUnavailableError('failed'))).toBe('failed')
  expect(shareProblemOf(new ShareUnavailableError('offline'))).toBe('offline')
})

test('a 404 of the public note is the not-found page, anything else can be retried', () => {
  expect(publicNoteProblemOf(new ApiError(404, 'E_SHARED_NOTE_NOT_FOUND'))).toBe('notFound')
  expect(publicNoteProblemOf(new ApiError(0, 'E_NETWORK'))).toBe('network')
  expect(publicNoteProblemOf(new ApiError(500, 'E_UNKNOWN'))).toBe('network')
  expect(publicNoteProblemOf(new Error('boom'))).toBe('network')
})

test('reads a well-formed slug from the route and refuses anything else', () => {
  expect(slugFromRoute('AAAAAAAAAAAA_-AAAAAAAA')).toBe('AAAAAAAAAAAA_-AAAAAAAA')
  expect(slugFromRoute('short')).toBeNull()
  expect(slugFromRoute('AAAAAAAAAAAAAAAAAAAAA/')).toBeNull()
  expect(slugFromRoute(['AAAAAAAAAAAAAAAAAAAAAA'])).toBeNull()
  expect(slugFromRoute(undefined)).toBeNull()
})
