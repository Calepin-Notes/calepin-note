import { afterEach, beforeEach, expect, test } from 'vitest'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, type TestClient } from '@/test/sync_client'

/** Eviction of the attachments removed by a pull is the engine's job, not the Dexie layer's (#149). */
let server: FakeSyncServer
let clients: TestClient[]

beforeEach(() => {
  server = new FakeSyncServer()
  clients = []
})
afterEach(async () => {
  await Promise.all(clients.map((client) => client.close()))
})

const deletedAttachment = {
  id: 'f1',
  user_id: 'u',
  revision: 2,
  sync_seq: 5,
  created_at: '2026-12-10T10:00:00.000Z',
  updated_at: '2026-12-10T11:00:00.000Z',
  deleted_at: '2026-12-10T11:00:00.000Z',
  note_id: 'n1',
  filename: 'a.webp',
  mime_type: 'image/webp',
  size_bytes: 3,
  sha256: 'abc',
}

async function clientPulling(onAttachmentsRemoved?: (ids: string[]) => void): Promise<TestClient> {
  const created = await createTestClient(server, 'device-a', { onAttachmentsRemoved })
  clients.push(created)
  created.transport.pull = async () => ({
    changes: [{ entity: 'attachments', data: { ...deletedAttachment } }],
    next_seq: 5,
    has_more: false,
  })
  return created
}

test('reports the attachments removed by a pull to its owner, with no Pinia active', async () => {
  const removed: string[][] = []
  const a = await clientPulling((ids) => removed.push(ids))

  expect(await a.engine.runCycle()).toBe('synced')

  expect(removed).toEqual([['f1']])
})

test('a pull that removes nothing does not call the eviction callback', async () => {
  const removed: string[][] = []
  const a = await clientPulling((ids) => removed.push(ids))
  a.transport.pull = async () => ({ changes: [], next_seq: 1, has_more: false })

  expect(await a.engine.runCycle()).toBe('synced')

  expect(removed).toEqual([])
})

test('a pull works without an eviction callback', async () => {
  const a = await clientPulling()

  expect(await a.engine.runCycle()).toBe('synced')
})
