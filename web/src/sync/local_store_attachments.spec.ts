import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, expect, test } from 'vitest'
import { LocalDatabase } from '@/db/database'
import { applyPullPage } from './local_store'

const name = 'calepin-attachments-pull-test'

afterEach(() => Dexie.delete(name))

const row = {
  id: 'f1',
  user_id: 'u',
  revision: 1,
  sync_seq: 4,
  created_at: '2026-12-10T10:00:00.000Z',
  updated_at: '2026-12-10T10:00:00.000Z',
  deleted_at: null,
  note_id: 'n1',
  filename: 'a.webp',
  mime_type: 'image/webp',
  size_bytes: 3,
  sha256: 'abc',
}

test('stores pulled attachment metadata as uploaded', async () => {
  const db = new LocalDatabase(name)

  await applyPullPage(db, {
    changes: [{ entity: 'attachments', data: { ...row } }],
    next_seq: 4,
    has_more: false,
  })

  expect(await db.attachments.toArray()).toEqual([{ ...row, upload_state: 'uploaded' }])
  db.close()
})

test('removes the cached file of a deleted attachment', async () => {
  const db = new LocalDatabase(name)
  await db.attachment_blobs.put({ id: 'f1', blob: new Blob(['x']) })

  await applyPullPage(db, {
    changes: [{ entity: 'attachments', data: { ...row, deleted_at: '2026-12-10T11:00:00.000Z' } }],
    next_seq: 5,
    has_more: false,
  })

  expect(await db.attachment_blobs.count()).toBe(0)
  expect((await db.attachments.get('f1'))?.deleted_at).toBe('2026-12-10T11:00:00.000Z')
  db.close()
})

test('does not bring back an attachment deleted here and not yet deleted on the server', async () => {
  const db = new LocalDatabase(name)
  await db.attachment_deletions.put({ id: 'f1' })

  await applyPullPage(db, {
    changes: [{ entity: 'attachments', data: { ...row } }],
    next_seq: 4,
    has_more: false,
  })

  expect(await db.attachments.count()).toBe(0)
  db.close()
})

test('returns the ids of the attachments deleted by the page, without any Pinia', async () => {
  const db = new LocalDatabase(name)

  const removed = await applyPullPage(db, {
    changes: [{ entity: 'attachments', data: { ...row, deleted_at: '2026-12-10T11:00:00.000Z' } }],
    next_seq: 5,
    has_more: false,
  })

  expect(removed).toEqual(['f1'])
  db.close()
})

test('returns nothing when the page removes no attachment', async () => {
  const db = new LocalDatabase(name)

  const removed = await applyPullPage(db, { changes: [{ entity: 'attachments', data: { ...row } }], next_seq: 4, has_more: false })

  expect(removed).toEqual([])
  db.close()
})
