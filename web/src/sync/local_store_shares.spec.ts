import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, expect, test } from 'vitest'
import { LocalDatabase } from '@/db/database'
import { applyPullPage, ensurePullBackfill, readCursor } from './local_store'

const name = 'calepin-shares-pull-test'

afterEach(() => Dexie.delete(name))

const row = {
  id: 's1',
  user_id: 'u',
  revision: 1,
  sync_seq: 4,
  created_at: '2026-12-10T10:00:00.000Z',
  updated_at: '2026-12-10T10:00:00.000Z',
  deleted_at: null,
  note_id: 'n1',
  public_slug: 'AAAAAAAAAAAAAAAAAAAAAA',
  revoked_at: null,
}

test('stores pulled public links without base nor outbox entry', async () => {
  const db = new LocalDatabase(name)

  await applyPullPage(db, {
    changes: [{ entity: 'shared_notes', data: { ...row } }],
    next_seq: 4,
    has_more: false,
  })

  expect(await db.shared_notes.toArray()).toEqual([row])
  expect(await db.bases.count()).toBe(0)
  expect(await db.outbox.count()).toBe(0)
  expect(await readCursor(db)).toBe(4)
  db.close()
})

test('a pulled revocation replaces the stored link', async () => {
  const db = new LocalDatabase(name)
  await db.shared_notes.put({ ...row })
  const revoked = { ...row, revision: 2, sync_seq: 6, revoked_at: '2026-12-10T11:00:00.000Z' }

  await applyPullPage(db, {
    changes: [{ entity: 'shared_notes', data: revoked }],
    next_seq: 6,
    has_more: false,
  })

  expect(await db.shared_notes.toArray()).toEqual([revoked])
  db.close()
})

test('rewinds the cursor once for a device that pulled before public links existed', async () => {
  const db = new LocalDatabase(name)
  await db.sync_state.bulkPut([
    { key: 'last_seq', value: 12 },
    { key: 'attachments_backfilled', value: true },
  ])

  await ensurePullBackfill(db)
  const rewound = await readCursor(db)
  await db.sync_state.put({ key: 'last_seq', value: 12 })
  await ensurePullBackfill(db)

  expect(rewound).toBe(0)
  expect(await readCursor(db)).toBe(12)
  expect((await db.sync_state.get('shares_backfilled'))?.value).toBe(true)
  db.close()
})
