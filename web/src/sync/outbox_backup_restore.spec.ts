import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { restoreOutbox, snapshotOutbox } from '@/db/outbox_backup'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, sampleNote, type TestClient } from '@/test/sync_client'
import { freezeNextBatch } from './local_store'

/**
 * The system erased the web view's storage (phone app, SPEC §8.10 ter): the
 * queue restored from the app's file reaches the server as if nothing happened.
 */
let server: FakeSyncServer
let clients: TestClient[]

beforeEach(() => {
  server = new FakeSyncServer()
  clients = []
})
afterEach(async () => {
  await Promise.all(clients.map((client) => client.close()))
})

async function client(name: string): Promise<TestClient> {
  const created = await createTestClient(server, name)
  clients.push(created)
  return created
}

/** The same phone, its database erased, opened again with the file `backup`. */
async function erasedPhone(backup: string | null): Promise<TestClient> {
  const phone = await client('phone-erased')
  expect(backup).not.toBeNull()
  expect(await restoreOutbox(phone.db, backup as string)).toBe(true)
  return phone
}

async function syncedNote(body: string) {
  const phone = await client('phone')
  const { notebook, note } = sampleNote('n1', { title: 'Plan', body })
  await phone.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  await phone.engine.runCycle()
  return phone
}

test('a note never sent reaches the server after the storage was erased', async () => {
  const phone = await client('phone')
  const { notebook, note } = sampleNote('n1', { title: 'Offline', body: 'written in the train' })
  await phone.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])

  const erased = await erasedPhone(await snapshotOutbox(phone.db))
  expect(await erased.engine.runCycle()).toBe('synced')

  expect(server.row('notes', 'n1')).toMatchObject({ title: 'Offline', body: 'written in the train' })
  expect(await erased.db.outbox.count()).toBe(0)
  expect(await erased.db.notes.get('n1')).toMatchObject({ revision: 1 })
})

test('an edit restored from the file merges with the one of another device', async () => {
  const phone = await syncedNote('one\ntwo\nthree')
  const other = await client('other')
  await other.engine.runCycle()
  await phone.editNote('n1', { body: 'ONE\ntwo\nthree' })
  const backup = await snapshotOutbox(phone.db)
  await other.editNote('n1', { body: 'one\ntwo\nTHREE' })
  await other.engine.runCycle()

  const erased = await erasedPhone(backup)
  await erased.engine.runCycle()
  await erased.engine.runCycle()

  expect(server.row('notes', 'n1')).toMatchObject({ body: 'ONE\ntwo\nTHREE' })
  expect(server.all('notes')).toHaveLength(1)
  expect(await erased.db.conflicts.count()).toBe(0)
})

test('a batch the server had already accepted is not applied twice', async () => {
  const phone = await syncedNote('draft')
  await phone.editNote('n1', { body: 'final' })
  const mutations = await freezeNextBatch(phone.db)
  const backup = await snapshotOutbox(phone.db)
  server.push(mutations)

  const erased = await erasedPhone(backup)
  await erased.engine.runCycle()

  expect(server.row('notes', 'n1')).toMatchObject({ body: 'final', revision: 2 })
  expect(server.all('notes')).toHaveLength(1)
  expect(await erased.db.outbox.count()).toBe(0)
})

test('a deletion never sent is not undone by the next pull', async () => {
  const phone = await syncedNote('bye')
  await phone.editNote('n1', { deleted_at: '2026-12-08T11:00:00.000Z' })

  const erased = await erasedPhone(await snapshotOutbox(phone.db))
  await erased.engine.runCycle()

  expect(server.row('notes', 'n1')?.deleted_at).not.toBeNull()
  expect((await erased.db.notes.get('n1'))?.deleted_at).not.toBeNull()
})

test('a database that still has its data ignores the file', async () => {
  const phone = await syncedNote('draft')
  await restoreOutbox(phone.db, null)
  await phone.editNote('n1', { body: 'old' })
  const backup = await snapshotOutbox(phone.db)
  await phone.editNote('n1', { body: 'newer' })
  await phone.engine.runCycle()

  expect(await restoreOutbox(phone.db, backup as string)).toBe(false)

  expect((await phone.db.notes.get('n1'))?.body).toBe('newer')
  expect(await phone.db.outbox.count()).toBe(0)
})
