import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { buildNoteTag, buildNotebook, buildTag } from '@/helpers/entities'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, sampleNote, testNow, type TestClient } from '@/test/sync_client'
import { SyncEngine } from './engine'
import { applyPullPage } from './local_store'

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

/** A note created on A and pulled by B. */
async function sharedNote(body = 'one\ntwo\nthree') {
  const [a, b] = [await client('device-a'), await client('device-b')]
  const { notebook, note } = sampleNote('n1', { title: 'Plan', body })
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  await a.engine.runCycle()
  await b.engine.runCycle()
  return { a, b }
}

test('pushes local writes, then stores the new revision and the base', async () => {
  const a = await client('device-a')
  const { notebook, note } = sampleNote('n1', { title: 'Hello' })
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])

  expect(await a.engine.runCycle()).toBe('synced')

  expect(server.row('notes', 'n1')).toMatchObject({ title: 'Hello', revision: 1 })
  expect(await a.db.notes.get('n1')).toMatchObject({
    revision: 1,
    sync_seq: server.row('notes', 'n1')?.sync_seq,
  })
  expect(await a.db.outbox.count()).toBe(0)
  expect((await a.db.bases.get(['notes', 'n1']))?.record).toMatchObject({ title: 'Hello', revision: 1 })
  expect(a.statuses.at(-1)).toMatchObject({ syncing: false, problem: null })
})

test('two devices editing the same lines offline lose nothing: one conflict copy', async () => {
  // The copy title carries the day: a fixed clock keeps the test true on any date.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 8, 12))
  onTestFinished(() => {
    vi.useRealTimers()
  })
  const { a, b } = await sharedNote()
  await a.editNote('n1', { body: 'one\nfrom A\nthree' })
  await b.editNote('n1', { body: 'one\nfrom B\nthree' })

  await a.engine.runCycle()
  await b.engine.runCycle()
  await a.engine.runCycle()

  const [notesA, notesB] = [await a.db.notes.toArray(), await b.db.notes.toArray()]
  expect(notesA.map((note) => note.body).toSorted()).toEqual(['one\nfrom A\nthree', 'one\nfrom B\nthree'])
  expect(notesB.map((note) => note.body).toSorted()).toEqual(notesA.map((note) => note.body).toSorted())
  expect((await b.db.notes.get('n1'))?.body).toBe('one\nfrom A\nthree')
  const copy = notesB.find((note) => note.id !== 'n1')
  expect(copy?.title).toBe('Plan (conflict on 08/12/2026)')
  expect(copy?.notebook_id).toBe('n1-nb')
  expect(await b.db.conflicts.toArray()).toMatchObject([{ entity_id: 'n1', copy_id: copy?.id }])
  expect(server.all('notes')).toHaveLength(2)
  expect(await b.db.outbox.count()).toBe(0)
})

test('edits on different lines merge without a conflict copy', async () => {
  const { a, b } = await sharedNote()
  await a.editNote('n1', { body: 'ONE\ntwo\nthree', title: 'Plan A' })
  await b.editNote('n1', { body: 'one\ntwo\nTHREE' })

  await a.engine.runCycle()
  await b.engine.runCycle()
  await a.engine.runCycle()

  const expected = { title: 'Plan A', body: 'ONE\ntwo\nTHREE' }
  expect(await a.db.notes.get('n1')).toMatchObject(expected)
  expect(await b.db.notes.get('n1')).toMatchObject(expected)
  expect(server.all('notes')).toHaveLength(1)
  expect(await b.db.conflicts.count()).toBe(0)
})

test('the conflict copy keeps the tags of the local note', async () => {
  const { a, b } = await sharedNote()
  const tag = buildTag({ userId: 'u', id: 't1', now: testNow }, 'Work', 'mint')
  await b.write([
    { entity: 'tags', record: tag },
    { entity: 'note_tags', record: buildNoteTag({ userId: 'u', id: 'l1', now: testNow }, 'n1', 't1') },
  ])
  await a.editNote('n1', { body: 'A' })
  await b.editNote('n1', { body: 'B' })

  await a.engine.runCycle()
  await b.engine.runCycle()

  const [conflict] = await b.db.conflicts.toArray()
  const copyLinks = await b.db.note_tags
    .where('note_id')
    .equals(conflict?.copy_id ?? '')
    .toArray()
  expect(copyLinks.map((link) => link.tag_id)).toEqual(['t1'])
  expect(server.all('note_tags')).toHaveLength(2)
})

test('replaying a push whose answer was lost duplicates nothing', async () => {
  const a = await client('device-a')
  const { notebook, note } = sampleNote('n1')
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  a.transport.faults.push('after')

  expect(await a.engine.runCycle()).toBe('failed')
  expect(await a.engine.runCycle()).toBe('synced')

  const [first, second] = a.transport.pushCalls
  expect(second?.map((mutation) => mutation.mutation_id)).toEqual(
    first?.map((mutation) => mutation.mutation_id)
  )
  expect(server.all('notes')).toHaveLength(1)
  expect(server.row('notes', 'n1')?.revision).toBe(1)
  expect(await a.db.notes.get('n1')).toMatchObject({ revision: 1 })
  expect(await a.db.outbox.count()).toBe(0)
})

test('a network cut in the middle of a multi-batch push resumes where it stopped', async () => {
  const a = await client('device-a')
  const { notebook } = sampleNote('x')
  const notes = Array.from({ length: 150 }, (_, index) => sampleNote(`n${index}`).note).map((note) => ({
    ...note,
    notebook_id: notebook.id,
  }))
  await a.write([
    { entity: 'notebooks', record: notebook },
    ...notes.map((record) => ({ entity: 'notes' as const, record })),
  ])
  const firstPush = a.transport.push.bind(a.transport)
  let calls = 0
  a.transport.push = async (mutations) => {
    calls += 1
    if (calls === 2) a.transport.faults.push('before')
    return firstPush(mutations)
  }

  expect(await a.engine.runCycle()).toBe('failed')
  expect(server.all('notes')).toHaveLength(99)
  expect(await a.engine.runCycle()).toBe('synced')

  expect(server.all('notes')).toHaveLength(150)
  expect(await a.db.outbox.count()).toBe(0)
  expect((await a.db.notes.toArray()).every((note) => note.revision === 1)).toBe(true)
})

test('deleted on A and edited on B: the note is restored with the edit', async () => {
  const { a, b } = await sharedNote()
  const deletedAt = new Date().toISOString()
  await a.editNote('n1', { deleted_at: deletedAt })
  await b.editNote('n1', { body: 'kept' })

  await a.engine.runCycle()
  await b.engine.runCycle()
  await a.engine.runCycle()

  expect(server.row('notes', 'n1')).toMatchObject({ deleted_at: null, body: 'kept' })
  expect(await a.db.notes.get('n1')).toMatchObject({ deleted_at: null, body: 'kept' })
  expect(await b.db.notes.get('n1')).toMatchObject({ deleted_at: null, body: 'kept' })
})

test('edited on A and deleted on B: the edit wins on B too', async () => {
  const { a, b } = await sharedNote()
  await a.editNote('n1', { body: 'edited' })
  await b.editNote('n1', { deleted_at: new Date().toISOString() })

  await a.engine.runCycle()
  await b.engine.runCycle()

  expect(await b.db.notes.get('n1')).toMatchObject({ deleted_at: null, body: 'edited' })
  expect(await b.db.outbox.count()).toBe(0)
})

test('an empty device pulls 5 000 notes page by page', { timeout: 60_000 }, async () => {
  const notebook = buildNotebook(
    { userId: 'u', id: 'nb', now: testNow },
    { name: 'Inbox', parentId: null, position: 1 }
  )
  server.write('notebooks', { ...notebook })
  Array.from({ length: 5000 }, (_, index) => sampleNote(`n${String(index).padStart(4, '0')}`).note).map(
    (note) => server.write('notes', { ...note, notebook_id: 'nb', body: `Body ${note.id}` })
  )
  const fresh = await client('device-fresh')
  const started = performance.now()

  expect(await fresh.engine.runCycle()).toBe('synced')

  expect(performance.now() - started).toBeLessThan(30_000)
  expect(await fresh.db.notes.count()).toBe(5000)
  expect(await fresh.db.bases.count()).toBe(5001)
  expect(fresh.transport.pullCalls).toBe(11)
  expect((await fresh.db.sync_state.get('last_seq'))?.value).toBe(5001)
  expect(await fresh.db.outbox.count()).toBe(0)
})

test('a 401 stops sync without emptying the outbox', async () => {
  const a = await client('device-a')
  const { notebook } = sampleNote('n1')
  await a.write([{ entity: 'notebooks', record: notebook }])
  a.transport.faults.push(401)

  expect(await a.engine.runCycle()).toBe('failed')
  expect(await a.engine.runCycle()).toBe('stopped')

  expect(a.statuses.at(-1)).toMatchObject({ problem: 'auth', syncing: false })
  expect(await a.db.outbox.count()).toBe(1)
  expect(a.transport.pushCalls).toHaveLength(1)
})

test('reports an unreachable server only when a cycle fails on the network', async () => {
  const onUnreachable = vi.fn()
  const a = await createTestClient(server, 'device-a', { onUnreachable })
  clients.push(a)
  a.transport.faults.push(503)

  expect(await a.engine.runCycle()).toBe('failed')
  expect(onUnreachable).not.toHaveBeenCalled()

  a.transport.faults.push('before')
  expect(await a.engine.runCycle()).toBe('failed')
  expect(onUnreachable).toHaveBeenCalledOnce()
})

test('syncNow does not restart a sync stopped by a 401; a new start does', async () => {
  const a = await client('device-a')
  a.engine.start()
  a.transport.faults.push(401)
  await a.engine.runCycle()
  const pulls = a.transport.pullCalls

  expect(await a.engine.syncNow()).toBe('stopped')
  expect(a.transport.pullCalls).toBe(pulls)

  a.engine.start()
  expect(await a.engine.runCycle()).toBe('synced')
  await a.engine.stop()
})

test('a session of another account stops sync with its own problem, outbox kept', async () => {
  const a = await client('device-a')
  const { notebook } = sampleNote('n1')
  await a.write([{ entity: 'notebooks', record: notebook }])
  a.engine.start()
  a.transport.faults.push(409)

  expect(await a.engine.runCycle()).toBe('failed')
  expect(await a.engine.syncNow()).toBe('stopped')

  expect(a.statuses.at(-1)).toMatchObject({ problem: 'account', syncing: false })
  expect(await a.db.outbox.count()).toBe(1)
  expect(a.transport.pushCalls).toHaveLength(1)
  await a.engine.stop()
})

test('one cycle at a time: a second request joins the running one, another tab is refused', async () => {
  const a = await client('device-a')
  let open!: () => void
  a.transport.gate = new Promise((resolve) => (open = resolve))
  const otherTab = new SyncEngine({
    db: a.db,
    userId: 'device-a',
    transport: a.transport,
    copyTitle: (t) => t,
    locks: null,
  })

  const first = a.engine.runCycle()
  const again = a.engine.runCycle()
  const other = await otherTab.runCycle()
  open()

  expect(again).toBe(first)
  expect(other).toBe('busy')
  expect(await first).toBe('synced')
  expect(a.transport.pullCalls).toBe(1)
})

test('a local tag named like an existing server tag is merged into it', async () => {
  const existing = buildTag({ userId: 'u', id: 'server-tag', now: testNow }, 'Work', 'rose')
  server.write('tags', { ...existing })
  const a = await client('device-a')
  const { notebook, note } = sampleNote('n1')
  const localTag = buildTag({ userId: 'u', id: 'local-tag', now: testNow }, 'work', 'mint')
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
    { entity: 'tags', record: localTag },
    { entity: 'note_tags', record: buildNoteTag({ userId: 'u', id: 'l1', now: testNow }, 'n1', 'local-tag') },
  ])

  expect(await a.engine.runCycle()).toBe('synced')

  expect(await a.db.tags.get('local-tag')).toMatchObject({ deleted_at: expect.any(String) })
  expect(await a.db.tags.get('server-tag')).toMatchObject({ name: 'Work', deleted_at: null })
  expect(server.row('note_tags', 'l1')).toMatchObject({ tag_id: 'server-tag', note_id: 'n1' })
  expect(server.row('tags', 'local-tag')).toBeUndefined()
  expect(await a.db.outbox.count()).toBe(0)
})

test('a pull does not overwrite a note edited locally since', async () => {
  const { a, b } = await sharedNote()
  await a.editNote('n1', { title: 'From A' })
  await a.engine.runCycle()
  await b.editNote('n1', { body: 'B is typing' })

  await applyPullPage(b.db, server.pull(0, 500))

  expect(await b.db.notes.get('n1')).toMatchObject({ title: 'Plan', body: 'B is typing' })
  expect((await b.db.bases.get(['notes', 'n1']))?.record).toMatchObject({ title: 'Plan', revision: 1 })
})

test('two default notebooks created offline end up as one after sync', async () => {
  const [a, b] = [await client('device-a'), await client('device-b')]
  const defaultOf = (id: string) =>
    buildNotebook(
      { userId: 'u', id, now: testNow },
      { name: 'Inbox', parentId: null, position: 1, isDefault: true }
    )
  await a.write([{ entity: 'notebooks', record: defaultOf('0190-b') }])
  await b.write([{ entity: 'notebooks', record: defaultOf('0190-a') }])

  await a.engine.runCycle()
  await b.engine.runCycle()
  await b.engine.runCycle()
  await a.engine.runCycle()

  const defaults = (await a.db.notebooks.toArray()).filter((notebook) => notebook.is_default)
  expect(defaults.map((notebook) => notebook.id)).toEqual(['0190-a'])
  expect(server.all('notebooks').filter((notebook) => notebook.is_default)).toHaveLength(1)
})

/** Waits (on real macrotasks, which fake-indexeddb uses) for the next finished cycle. */
async function nextIdle(target: TestClient): Promise<void> {
  const idle = () => target.statuses.filter((status) => !status.syncing).length
  const before = idle()
  // A real macrotask (setImmediate is not faked, unlike setTimeout).
  const { setImmediate } = globalThis as unknown as { setImmediate: (callback: () => void) => void }
  while (idle() === before) await new Promise<void>((resolve) => setImmediate(resolve))
}

test('retries with exponential backoff, then every 30 s once synced', async () => {
  const a = await client('device-a')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const startedAt = Date.now()
  const pulls: number[] = []
  const pull = a.transport.pull.bind(a.transport)
  a.transport.pull = (since, limit) => {
    pulls.push(Date.now() - startedAt)
    return pull(since, limit)
  }
  a.transport.faults.push('before', 'before', 503)

  a.engine.start()
  for (const delay of [0, 2_000, 4_000, 8_000, 30_000]) {
    const idle = nextIdle(a)
    await vi.advanceTimersByTimeAsync(delay)
    await idle
  }
  await a.engine.stop()
  vi.useRealTimers()

  expect(pulls).toEqual([0, 2_000, 6_000, 14_000, 44_000])
  const finished = a.statuses.filter((status) => !status.syncing)
  expect(finished.map((status) => status.problem)).toEqual(['offline', 'offline', 'server', null, null])
})

test('stop abandons a request that never answers and ignores its outcome', async () => {
  const a = await client('device-a')
  a.transport.gate = new Promise(() => undefined)
  a.engine.start()
  const cycle = a.engine.runCycle()

  await a.engine.stop()

  expect(await cycle).toBe('stopped')
  expect(await a.engine.runCycle()).toBe('stopped')
  expect(a.statuses.at(-1)?.syncing).toBe(true)
})

test('a refused creation leaves the outbox, is listed as not synced and is logged without content', async () => {
  const rejections: unknown[] = []
  const a = await createTestClient(server, 'device-r', {
    onRejected: (rejection) => rejections.push(rejection),
  })
  clients.push(a)
  const { note } = sampleNote('n1', { title: 'Private title', body: 'Private body' })
  await a.write([{ entity: 'notes', record: note }])

  expect(await a.engine.runCycle()).toBe('synced')

  expect(rejections).toEqual([{ entity: 'notes', id: 'n1', op: 'upsert', reason: 'invalid' }])
  expect(await a.db.outbox.count()).toBe(0)
  expect((await a.db.notes.get('n1'))?.body).toBe('Private body')
  expect(await a.db.sync_failures.toArray()).toMatchObject([{ entity: 'notes', id: 'n1', reason: 'invalid' }])
})

test('a server signal pulls shortly instead of waiting for the next 30 s cycle', async () => {
  const a = await client('device-a')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const startedAt = Date.now()
  const pulls: number[] = []
  const pull = a.transport.pull.bind(a.transport)
  a.transport.pull = (since, limit) => {
    pulls.push(Date.now() - startedAt)
    return pull(since, limit)
  }

  a.engine.start()
  const first = nextIdle(a)
  await vi.advanceTimersByTimeAsync(0)
  await first
  a.engine.serverChanged()
  const second = nextIdle(a)
  await vi.advanceTimersByTimeAsync(300)
  await second
  await a.engine.stop()
  vi.useRealTimers()

  expect(pulls).toEqual([0, 300])
})

test('a device that never asked for attachments pulls again from 0, once', async () => {
  const { notebook } = sampleNote('n1')
  server.write('notebooks', { ...notebook })
  const a = await client('device-a')
  // A cursor left by an earlier version, before attachments were requested.
  await a.db.sync_state.put({ key: 'last_seq', value: 1 })
  const pull = vi.spyOn(a.transport, 'pull')

  await a.engine.runCycle()
  await a.engine.runCycle()

  expect(pull.mock.calls.map((call) => call[0])).toEqual([0, 1])
  expect((await a.db.sync_state.get('attachments_backfilled'))?.value).toBe(true)
  expect((await a.db.sync_state.get('shares_backfilled'))?.value).toBe(true)
})

test('a device that pulled attachments before public links existed pulls again from 0, once', async () => {
  const { notebook } = sampleNote('n1')
  server.write('notebooks', { ...notebook })
  const a = await client('device-a')
  // The state left by the version before public links: cursor moved, attachments asked for.
  await a.db.sync_state.bulkPut([
    { key: 'last_seq', value: 1 },
    { key: 'attachments_backfilled', value: true },
  ])
  const pull = vi.spyOn(a.transport, 'pull')

  await a.engine.runCycle()
  await a.engine.runCycle()

  expect(pull.mock.calls.map((call) => call[0])).toEqual([0, 1])
  expect((await a.db.sync_state.get('shares_backfilled'))?.value).toBe(true)
})
