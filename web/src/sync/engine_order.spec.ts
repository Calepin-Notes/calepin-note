import { afterEach, beforeEach, expect, test } from 'vitest'
import type { NoteTag, Tag } from '@calepin/shared'
import { buildNoteTag, buildNotebook, buildTag, touch } from '@/helpers/entities'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, sampleNote, testNow, type TestClient } from '@/test/sync_client'

/**
 * Push order and duplicate handling (docs/sync-protocol.md "Ordre
 * d'envoi", "Résultats de poussée"): regression tests of the phase 4 review.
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

const ctx = (id: string) => ({ userId: 'u', id, now: testNow })
const later = '2026-12-08T11:00:00.000Z'

/** A synced note `n1` in notebook `n1-nb`, with the tag `t1` ("x") linked by `l1`. */
async function taggedNote(target: TestClient) {
  const { notebook, note } = sampleNote('n1')
  const tag = buildTag(ctx('t1'), 'x', 'mint')
  await target.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
    { entity: 'tags', record: tag },
    { entity: 'note_tags', record: buildNoteTag(ctx('l1'), 'n1', 't1') },
  ])
  expect(await target.engine.runCycle()).toBe('synced')
}

async function deleteRow<E extends 'tags' | 'note_tags'>(target: TestClient, entity: E, id: string) {
  const row = (await target.db.table(entity).get(id)) as Tag | NoteTag
  await target.write([{ entity, record: touch(row, { deleted_at: later }, later) } as never])
}

const liveIds = (rows: { id: string; deleted_at: string | null }[]) =>
  rows.filter((row) => row.deleted_at === null).map((row) => row.id)

test('a push cut before the server is re-sent in its order: a note moved into a new notebook syncs', async () => {
  const a = await client('device-a')
  const { notebook, note } = sampleNote('n1')
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  await a.engine.runCycle()
  await a.editNote('n1', { title: 'Edited first' })
  const fresh = buildNotebook(ctx('nb-new'), { name: 'New', parentId: null, position: 2 })
  await a.write([{ entity: 'notebooks', record: fresh }])
  await a.editNote('n1', { notebook_id: 'nb-new' })
  a.transport.faults.push('before')

  expect(await a.engine.runCycle()).toBe('failed')
  expect(await a.engine.runCycle()).toBe('synced')

  expect(server.row('notes', 'n1')).toMatchObject({ notebook_id: 'nb-new', title: 'Edited first' })
  expect(await a.db.outbox.count()).toBe(0)
  expect(await a.db.sync_failures.count()).toBe(0)
})

test('removing then adding the same tag back keeps the note tagged everywhere', async () => {
  const a = await client('device-a')
  await taggedNote(a)
  await deleteRow(a, 'note_tags', 'l1')
  await a.write([{ entity: 'note_tags', record: buildNoteTag(ctx('l2'), 'n1', 't1') }])

  expect(await a.engine.runCycle()).toBe('synced')

  expect(liveIds(server.all('note_tags'))).toEqual(['l2'])
  expect(liveIds(await a.db.note_tags.toArray())).toEqual(['l2'])
  expect(await a.db.outbox.count()).toBe(0)
})

test('deleting a tag then creating one with the same name keeps the new tag and its links', async () => {
  const a = await client('device-a')
  await taggedNote(a)
  await deleteRow(a, 'tags', 't1')
  await deleteRow(a, 'note_tags', 'l1')
  await a.write([
    { entity: 'tags', record: buildTag(ctx('t2'), 'x', 'rose') },
    { entity: 'note_tags', record: buildNoteTag(ctx('l2'), 'n1', 't2') },
  ])

  expect(await a.engine.runCycle()).toBe('synced')

  expect(liveIds(server.all('tags'))).toEqual(['t2'])
  expect(server.row('note_tags', 'l2')).toMatchObject({ tag_id: 't2', deleted_at: null })
  expect(liveIds(await a.db.tags.toArray())).toEqual(['t2'])
  expect(liveIds(await a.db.note_tags.toArray())).toEqual(['l2'])
  expect(await a.db.outbox.count()).toBe(0)
})

test('two devices adding the same tag to the same note offline end with the server link only', async () => {
  const [a, b] = [await client('device-a'), await client('device-b')]
  const { notebook, note } = sampleNote('n1')
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
    { entity: 'tags', record: buildTag(ctx('t1'), 'x', 'mint') },
  ])
  await a.engine.runCycle()
  await b.engine.runCycle()
  await a.write([{ entity: 'note_tags', record: buildNoteTag(ctx('la'), 'n1', 't1') }])
  await b.write([{ entity: 'note_tags', record: buildNoteTag(ctx('lb'), 'n1', 't1') }])

  await a.engine.runCycle()
  expect(await b.engine.runCycle()).toBe('synced')

  expect(liveIds(server.all('note_tags'))).toEqual(['la'])
  expect(await b.db.note_tags.toArray()).toMatchObject([
    { id: 'la', note_id: 'n1', tag_id: 't1', revision: 1 },
  ])
  expect((await b.db.bases.get(['note_tags', 'la']))?.record).toMatchObject({ revision: 1 })
  expect(await b.db.bases.get(['note_tags', 'lb'])).toBeUndefined()
  expect(await b.db.outbox.count()).toBe(0)
  expect(await b.db.sync_failures.count()).toBe(0)
})

test('a new tag colliding with a tag deleted locally is sent again after the deletion, not merged', async () => {
  const a = await client('device-a')
  const { notebook, note } = sampleNote('n1')
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  await a.engine.runCycle()
  // A creates "x" (with a link) while the server is failing; another device created "x" meanwhile.
  await a.write([
    { entity: 'tags', record: buildTag(ctx('t-local'), 'x', 'mint') },
    { entity: 'note_tags', record: buildNoteTag(ctx('l-local'), 'n1', 't-local') },
  ])
  server.write('tags', { ...buildTag(ctx('t-other'), 'x', 'rose') })
  a.transport.faults.push(503)
  expect(await a.engine.runCycle()).toBe('failed')
  expect(await a.db.tags.get('t-other')).toBeDefined()
  // A deletes the other device's tag: its own "x" must survive.
  await deleteRow(a, 'tags', 't-other')

  expect(await a.engine.runCycle()).toBe('synced')

  expect(liveIds(server.all('tags'))).toEqual(['t-local'])
  expect(server.row('note_tags', 'l-local')).toMatchObject({ tag_id: 't-local', deleted_at: null })
  expect(liveIds(await a.db.tags.toArray())).toEqual(['t-local'])
  expect(liveIds(await a.db.note_tags.toArray())).toEqual(['l-local'])
  expect(await a.db.outbox.count()).toBe(0)
  expect(await a.db.sync_failures.count()).toBe(0)
})
