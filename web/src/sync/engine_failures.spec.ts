import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { SyncMutation } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from '@/helpers/entities'
import { syncTimings } from '@/helpers/sync_timing'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, sampleNote, testNow, type TestClient } from '@/test/sync_client'
import type { SyncEngineOptions } from './engine'
import type { LockManagerLike } from './lock'

/**
 * Rejections and refused requests never leave the local copy diverging nor
 * block the queue (docs/sync-protocol.md "Résultats de poussée", "Lots
 * refusés"): regression tests of the phase 4 review.
 */
let server: FakeSyncServer
let clients: TestClient[]

beforeEach(() => {
  server = new FakeSyncServer()
  clients = []
})
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(clients.map((client) => client.close()))
})

async function client(name: string, options: Partial<SyncEngineOptions> = {}): Promise<TestClient> {
  const created = await createTestClient(server, name, options)
  clients.push(created)
  return created
}

const ctx = (id: string) => ({ userId: 'u', id, now: testNow })
const notebookOf = (id: string, parentId: string | null = null) =>
  buildNotebook(ctx(id), { name: id, parentId, position: 1 })

/** Three new notes in one synced notebook, each body `size` characters long. */
async function threeNotes(target: TestClient, size = 10) {
  const notebook = notebookOf('nb')
  await target.write([{ entity: 'notebooks', record: notebook }])
  await target.engine.runCycle()
  const notes = ['a', 'b', 'c'].map((id) => buildNote(ctx(id), { notebookId: 'nb', body: id.repeat(size) }))
  await target.write(notes.map((record) => ({ entity: 'notes' as const, record })))
  target.transport.pushCalls = []
}

const sentIds = (target: TestClient) =>
  target.transport.pushCalls.map((call) => call.map((mutation) => mutation.id))

test('a notebook move refused as a cycle takes the server version back', async () => {
  const [a, b] = [await client('device-a'), await client('device-b')]
  await a.write([
    { entity: 'notebooks', record: notebookOf('p') },
    { entity: 'notebooks', record: notebookOf('q') },
  ])
  await a.engine.runCycle()
  await b.engine.runCycle()
  const moveUnder = async (target: TestClient, id: string, parentId: string) => {
    const notebook = await target.db.notebooks.get(id)
    if (notebook) await target.write([{ entity: 'notebooks', record: { ...notebook, parent_id: parentId } }])
  }
  await moveUnder(a, 'p', 'q')
  await moveUnder(b, 'q', 'p')

  await a.engine.runCycle()
  expect(await b.engine.runCycle()).toBe('synced')

  expect(await b.db.notebooks.get('q')).toMatchObject({ parent_id: null, revision: 1 })
  expect(await b.db.notebooks.get('p')).toMatchObject({ parent_id: 'q', revision: 2 })
  expect((await b.db.bases.get(['notebooks', 'q']))?.record).toMatchObject({ parent_id: null, revision: 1 })
  expect(await b.db.outbox.count()).toBe(0)
  expect(await b.db.sync_failures.count()).toBe(0)
})

test('a refused creation and its dependants are kept locally and listed as not synced', async () => {
  const a = await client('device-a')
  const note = buildNote(ctx('n1'), { notebookId: 'never-sent' })
  await a.write([
    { entity: 'notes', record: note },
    { entity: 'tags', record: buildTag(ctx('t1'), 'x', 'mint') },
    { entity: 'note_tags', record: buildNoteTag(ctx('l1'), 'n1', 't1') },
  ])

  expect(await a.engine.runCycle()).toBe('synced')

  const failures = await a.db.sync_failures.toArray()
  expect(failures.map((failure) => [failure.entity, failure.id, failure.reason])).toEqual([
    ['note_tags', 'l1', 'invalid'],
    ['notes', 'n1', 'invalid'],
  ])
  expect(await a.db.notes.get('n1')).toMatchObject({ revision: 0 })
  expect(server.row('tags', 't1')).toBeDefined()
  expect(await a.db.outbox.count()).toBe(0)
})

test('an entity listed as not synced leaves the list once a later push is accepted', async () => {
  const a = await client('device-a')
  await a.write([{ entity: 'notes', record: buildNote(ctx('n1'), { notebookId: 'nb' }) }])
  await a.engine.runCycle()
  expect(await a.db.sync_failures.count()).toBe(1)

  await a.write([{ entity: 'notebooks', record: notebookOf('nb') }])
  await a.editNote('n1', { title: 'Now valid' })
  await a.engine.runCycle()

  expect(server.row('notes', 'n1')).toMatchObject({ title: 'Now valid' })
  expect(await a.db.sync_failures.count()).toBe(0)
})

test('splits pushes below the byte limit', async () => {
  const a = await client('device-a', { maxPushBytes: 1500 })
  await threeNotes(a, 600)

  expect(await a.engine.runCycle()).toBe('synced')

  expect(sentIds(a)).toEqual([['a'], ['b'], ['c']])
  expect(server.all('notes')).toHaveLength(3)
})

test('a 413 splits the batch in halves until it passes', async () => {
  const a = await client('device-a')
  await threeNotes(a)
  a.transport.faults.push(413)

  expect(await a.engine.runCycle()).toBe('synced')

  expect(sentIds(a)).toEqual([['a', 'b', 'c'], ['a', 'b'], ['c']])
  expect(server.all('notes')).toHaveLength(3)
  expect(await a.db.outbox.count()).toBe(0)
})

/** The server refuses (422) any push holding the note `b`. */
function refuseNoteB(target: TestClient, status = 422) {
  const push = target.transport.push.bind(target.transport)
  target.transport.push = async (mutations: SyncMutation[]) => {
    if (mutations.some((mutation) => mutation.id === 'b')) {
      target.transport.pushCalls.push(mutations)
      throw new ApiError(status, 'E_VALIDATION_ERROR')
    }
    return push(mutations)
  }
}

test('a 422 isolates the faulty mutation, sends the others and lists it as not synced', async () => {
  const a = await client('device-a')
  await threeNotes(a)
  refuseNoteB(a)

  expect(await a.engine.runCycle()).toBe('synced')

  expect(sentIds(a)).toEqual([['a', 'b', 'c'], ['a', 'b'], ['a'], ['b'], ['c']])
  expect(
    server
      .all('notes')
      .map((note) => note.id)
      .toSorted()
  ).toEqual(['a', 'c'])
  expect(await a.db.sync_failures.toArray()).toMatchObject([{ entity: 'notes', id: 'b', reason: 'request' }])
  expect(await a.db.outbox.count()).toBe(0)
})

test('a 413 on a mutation sent alone lists it as not synced', async () => {
  const a = await client('device-a')
  await threeNotes(a)
  refuseNoteB(a, 413)

  expect(await a.engine.runCycle()).toBe('synced')

  expect(await a.db.sync_failures.toArray()).toMatchObject([{ id: 'b', reason: 'request' }])
})

test('a 429 never splits the batch: the engine backs off and keeps the outbox', async () => {
  const a = await client('device-a')
  await threeNotes(a)
  a.transport.faults.push(429)

  expect(await a.engine.runCycle()).toBe('failed')

  expect(sentIds(a)).toEqual([['a', 'b', 'c']])
  expect(a.statuses.at(-1)).toMatchObject({ problem: 'server' })
  expect(await a.db.outbox.count()).toBe(3)
  expect(await a.engine.runCycle()).toBe('synced')
})

test('a failing push still pulls the changes of other devices', async () => {
  const a = await client('device-a')
  await threeNotes(a)
  const { notebook, note } = sampleNote('remote', { title: 'From B' })
  server.write('notebooks', { ...notebook })
  server.write('notes', { ...note })
  a.transport.faults.push(503)

  expect(await a.engine.runCycle()).toBe('failed')

  expect(await a.db.notes.get('remote')).toMatchObject({ title: 'From B' })
  expect(await a.db.outbox.count()).toBe(3)
})

test('pushes 5 000 pending notes, loading each record about once', { timeout: 60_000 }, async () => {
  const a = await client('device-a')
  const notes = Array.from({ length: 5000 }, (_, index) =>
    buildNote(ctx(`n${String(index).padStart(4, '0')}`), { notebookId: 'nb', body: `Body ${index}` })
  )
  await a.write([
    { entity: 'notebooks', record: notebookOf('nb') },
    ...notes.map((record) => ({ entity: 'notes' as const, record })),
  ])
  const bulkGet = vi.spyOn(a.db.notes, 'bulkGet')
  const started = performance.now()

  expect(await a.engine.runCycle()).toBe('synced')

  const loaded = bulkGet.mock.calls.reduce((total, [keys]) => total + keys.length, 0)
  expect(loaded).toBeLessThanOrEqual(5000)
  expect(performance.now() - started).toBeLessThan(45_000)
  expect(server.all('notes')).toHaveLength(5000)
  expect(await a.db.outbox.count()).toBe(0)
})

test('after another tab held the lock, the next cycle runs after the write delay, not 30 s', async () => {
  let busy = true
  const requests: number[] = []
  let startedAt = 0
  const locks: LockManagerLike = {
    request: async (_name, _options, callback) => {
      requests.push(Date.now() - startedAt)
      return callback(busy ? null : {})
    },
  }
  const a = await client('device-l', { locks })
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  startedAt = Date.now()

  a.engine.start()
  await vi.advanceTimersByTimeAsync(0)
  await vi.waitFor(() => expect(requests).toHaveLength(1))
  busy = false
  await vi.advanceTimersByTimeAsync(syncTimings.afterWriteMs)
  await vi.waitFor(() => expect(requests).toHaveLength(2))
  await a.engine.stop()

  expect(requests).toEqual([0, syncTimings.afterWriteMs])
})
