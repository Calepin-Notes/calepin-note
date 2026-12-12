import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, expect, test } from 'vitest'
import type { SharedNote } from '@calepin/shared'
import { LocalDatabase } from './database'
import { revokeStoredShare, storeSharedNote } from './shared_notes'

const name = 'calepin-shared-notes-test'
const now = '2026-12-11T08:00:00.000Z'
let db: LocalDatabase

const share: SharedNote = {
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

beforeEach(() => {
  db = new LocalDatabase(name)
})

afterEach(async () => {
  db.close()
  await Dexie.delete(name)
})

test('stores a link answered by the server, outside the outbox', async () => {
  await storeSharedNote(db, share)

  expect(await db.shared_notes.toArray()).toEqual([share])
  expect(await db.outbox.count()).toBe(0)
})

test('storing the same link again replaces it', async () => {
  await storeSharedNote(db, share)
  await storeSharedNote(db, { ...share, revision: 2 })

  expect(await db.shared_notes.toArray()).toEqual([{ ...share, revision: 2 }])
})

test('marks the active link of a note as revoked', async () => {
  await storeSharedNote(db, share)
  await storeSharedNote(db, { ...share, id: 's2', note_id: 'n2' })

  const revoked = await revokeStoredShare(db, 'n1', now)

  expect(revoked).toEqual({ ...share, revoked_at: now, updated_at: now })
  expect((await db.shared_notes.get('s1'))?.revoked_at).toBe(now)
  expect((await db.shared_notes.get('s2'))?.revoked_at).toBeNull()
  expect(await db.outbox.count()).toBe(0)
})

test('revoking a note without an active link changes nothing', async () => {
  const old = { ...share, revoked_at: '2026-12-10T12:00:00.000Z' }
  await storeSharedNote(db, old)

  expect(await revokeStoredShare(db, 'n1', now)).toBeNull()
  expect(await db.shared_notes.toArray()).toEqual([old])
})
