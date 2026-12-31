// Loaded first: it installs fake-indexeddb before Dexie is imported.
import { createTestClient, sampleNote, type TestClient } from '@/test/sync_client'
import { expect, onTestFinished, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { runWrite } from '@/db/writes'
import { FakeSyncServer } from '@/test/fake_sync_server'

const monday = '2026-12-07T09:00:00.000Z'
const tuesday = '2026-12-08T09:00:00.000Z'
const list = (...marks: string[]) => marks.map((mark, index) => `- [${mark}] task ${index + 1}`).join('\n')

/** A device where a note with open tasks is already synced. */
async function syncedDevice(body = list(' ', ' ')) {
  const server = new FakeSyncServer()
  const device = await createTestClient(server, 'device-a')
  onTestFinished(() => device.close())
  const { notebook, note } = sampleNote('n1', { body })
  await device.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  await device.engine.syncNow()
  device.transport.pushCalls = []
  return { server, device }
}

/** Edits the note as if the clock of the device said `at`. */
function editAt(device: TestClient, at: string, changes: Partial<Note>) {
  return runWrite(device.db, async (tx) => {
    const note = await tx.get('notes', 'n1')
    if (note) await tx.put([{ entity: 'notes', record: { ...note, ...changes, updated_at: at } }])
  })
}

const pushedNotes = (device: TestClient) =>
  device.transport.pushCalls.flat().filter((mutation) => mutation.entity === 'notes')

test('tasks checked over several days offline are pushed once, each with its own date', async () => {
  const { device } = await syncedDevice()
  await editAt(device, monday, { body: list('x', ' ') })
  await editAt(device, tuesday, { body: list('x', 'x') })

  await device.engine.syncNow()

  expect(pushedNotes(device)).toHaveLength(1)
  expect(pushedNotes(device)[0]?.task_checks).toEqual([
    { at: monday, count: 1 },
    { at: tuesday, count: 1 },
  ])
})

test('a note edited without checking anything says so', async () => {
  const { device } = await syncedDevice(list('x', ' '))
  await editAt(device, monday, { body: '- [x] task one\n- [ ] task 2' })

  await device.engine.syncNow()

  expect(pushedNotes(device)[0]?.task_checks).toEqual([])
})

test('a new note sends the tasks checked since it was written, not those it came with', async () => {
  const device = await createTestClient(new FakeSyncServer(), 'device-a')
  onTestFinished(() => device.close())
  const { notebook, note } = sampleNote('n1', { body: list('x', ' ') })
  await device.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  await editAt(device, tuesday, { body: list('x', 'x') })

  await device.engine.syncNow()

  expect(pushedNotes(device)[0]?.task_checks).toEqual([{ at: tuesday, count: 1 }])
})

test('a push whose answer was lost is sent again with the same checks', async () => {
  const { device } = await syncedDevice()
  await editAt(device, monday, { body: list('x', ' ') })
  device.transport.faults.push('after')
  await device.engine.syncNow()
  await editAt(device, tuesday, { body: list('x', 'x') })

  await device.engine.syncNow()

  const sent = pushedNotes(device)
  expect(sent[1]).toEqual(sent[0])
  expect(sent.at(-1)?.task_checks).toEqual([{ at: tuesday, count: 1 }])
})

test('an entry queued by an earlier version of the app sends no checks', async () => {
  const { device } = await syncedDevice()
  await editAt(device, monday, { body: list('x', ' ') })
  await device.db.outbox.toCollection().modify((entry) => {
    delete entry.task_log
  })
  await editAt(device, tuesday, { body: list('x', 'x') })

  await device.engine.syncNow()

  expect(pushedNotes(device)[0]).not.toHaveProperty('task_checks')
})

test('a merged conflict keeps the dates, without the tasks the server already has checked', async () => {
  const far = (first: string, last: string) => `- [${first}] first\n\nSome text.\n\nMore.\n\n- [${last}] last`
  const { server, device } = await syncedDevice(far(' ', ' '))
  await editAt(device, monday, { body: far('x', ' ') })
  await editAt(device, tuesday, { body: far('x', 'x') })
  server.write('notes', { id: 'n1', body: far('x', ' ') })

  await device.engine.syncNow()

  expect(server.row('notes', 'n1')?.body).toBe(far('x', 'x'))
  expect(pushedNotes(device).at(-1)?.task_checks).toEqual([{ at: tuesday, count: 1 }])
})

test('a conflict copy carries the checks made on this device', async () => {
  const { server, device } = await syncedDevice('- [ ] a')
  await editAt(device, monday, { body: '- [x] a, done here' })
  server.write('notes', { id: 'n1', body: '- [ ] a, changed there' })

  await device.engine.syncNow()

  const copy = pushedNotes(device).find((mutation) => mutation.id !== 'n1')
  expect(copy?.task_checks).toEqual([{ at: monday, count: 1 }])
})

test('tasks checked on another device are never sent by this one', async () => {
  const { server, device } = await syncedDevice()
  server.write('notes', { id: 'n1', body: list('x', ' ') })
  await device.engine.syncNow()
  await editAt(device, tuesday, { title: 'Renamed' })

  await device.engine.syncNow()

  expect(pushedNotes(device).at(-1)?.task_checks).toEqual([])
})

test('only notes carry checks', async () => {
  const { device } = await syncedDevice()
  const { notebook } = sampleNote('other')
  await device.write([{ entity: 'notebooks', record: notebook }])

  await device.engine.syncNow()

  expect(device.transport.pushCalls.flat()[0]).not.toHaveProperty('task_checks')
})
