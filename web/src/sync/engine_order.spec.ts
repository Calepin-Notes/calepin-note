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

/** Tags named after `names` (`t1`, `t2`…), synced. */
async function syncedTags(target: TestClient, names: readonly string[]) {
  await target.write(
    names.map((name, index) => ({ entity: 'tags', record: buildTag(ctx(`t${index + 1}`), name, 'mint') }))
  )
  expect(await target.engine.runCycle()).toBe('synced')
}

async function renameTag(target: TestClient, id: string, name: string) {
  const tag = (await target.db.tags.get(id)) as Tag
  await target.write([{ entity: 'tags', record: touch(tag, { name }, later) }])
}

const serverNames = () =>
  Object.fromEntries(
    server
      .all('tags')
      .filter((tag) => tag.deleted_at === null)
      .map((tag) => [tag.id, tag.name])
  )

async function expectAllSent(target: TestClient) {
  expect(await target.engine.runCycle()).toBe('synced')
  expect(await target.db.outbox.count()).toBe(0)
  expect(await target.db.sync_failures.count()).toBe(0)
}

test('a tag renamed to a name freed by a later rename is sent again after it', async () => {
  const a = await client('device-a')
  await syncedTags(a, ['a', 'b'])
  await renameTag(a, 't1', 'tmp')
  await renameTag(a, 't2', 'c')
  await renameTag(a, 't1', 'b')

  await expectAllSent(a)

  expect(serverNames()).toEqual({ t1: 'b', t2: 'c' })
})

test('a tag renamed to a name freed by a later deletion is sent again after it', async () => {
  const a = await client('device-a')
  await syncedTags(a, ['a', 'b'])
  await renameTag(a, 't1', 'tmp')
  await deleteRow(a, 'tags', 't2')
  await renameTag(a, 't1', 'b')

  await expectAllSent(a)

  expect(serverNames()).toEqual({ t1: 'b' })
})

test('two tags swapping their names both get their new name', async () => {
  const a = await client('device-a')
  await syncedTags(a, ['a', 'b'])
  await renameTag(a, 't1', 'tmp')
  await renameTag(a, 't2', 'a')
  await renameTag(a, 't1', 'b')

  await expectAllSent(a)

  expect(serverNames()).toEqual({ t1: 'b', t2: 'a' })
  expect((await a.db.tags.toArray()).map((tag) => tag.name)).toEqual(['b', 'a'])
})

test('three tags exchanging their names in a circle all get their new name', async () => {
  const a = await client('device-a')
  await syncedTags(a, ['a', 'b', 'c'])
  await renameTag(a, 't1', 'tmp')
  await renameTag(a, 't3', 'a')
  await renameTag(a, 't2', 'c')
  await renameTag(a, 't1', 'b')

  await expectAllSent(a)

  expect(serverNames()).toEqual({ t1: 'b', t2: 'c', t3: 'a' })
})

test('a swap cut after its intermediate name resumes and ends with the new names', async () => {
  const a = await client('device-a')
  await syncedTags(a, ['a', 'b'])
  await renameTag(a, 't1', 'tmp')
  await renameTag(a, 't2', 'a')
  await renameTag(a, 't1', 'b')
  // The round sending the intermediate name is applied, its answer lost.
  const push = a.transport.push.bind(a.transport)
  let rounds = 0
  a.transport.push = (mutations) => {
    rounds += 1
    if (rounds === 2) a.transport.faults.push('after')
    return push(mutations)
  }
  expect(await a.engine.runCycle()).toBe('failed')

  await expectAllSent(a)

  expect(serverNames()).toEqual({ t1: 'b', t2: 'a' })
})

test('a new tag taking a name about to be freed is not merged into the renamed tag', async () => {
  const a = await client('device-a')
  await syncedTags(a, ['a', 'b'])
  await renameTag(a, 't1', 'tmp')
  await renameTag(a, 't2', 'c')
  await renameTag(a, 't1', 'b')
  await a.write([{ entity: 'tags', record: buildTag(ctx('t3'), 'a', 'rose') }])

  await expectAllSent(a)

  expect(serverNames()).toEqual({ t1: 'b', t2: 'c', t3: 'a' })
})

test('a rename to a name held by a tag that keeps it is still listed as not synced', async () => {
  const a = await client('device-a')
  await syncedTags(a, ['a'])
  server.write('tags', { ...buildTag(ctx('t-other'), 'b', 'rose') })
  await renameTag(a, 't1', 'b')

  expect(await a.engine.runCycle()).toBe('synced')

  expect(await a.db.outbox.count()).toBe(0)
  expect(await a.db.sync_failures.toArray()).toMatchObject([{ id: 't1', reason: 'duplicate' }])
})
