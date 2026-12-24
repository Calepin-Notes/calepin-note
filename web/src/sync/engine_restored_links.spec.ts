import { afterEach, beforeEach, expect, test } from 'vitest'
import type { NoteTag, Tag } from '@calepin/shared'
import { buildNoteTag, buildTag, touch } from '@/helpers/entities'
import { deleteNotesForever, removeTag } from '@/helpers/library_changes'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, sampleNote, testNow, type TestClient } from '@/test/sync_client'

/**
 * Tags of a note deleted on one device and modified on another
 * (docs/sync-protocol.md "Liens d'une note remise en état", issue #19).
 */
let server: FakeSyncServer
let a: TestClient
let b: TestClient

const ctx = (id: string) => ({ userId: 'u', id, now: testNow })
const later = '2026-12-08T11:00:00.000Z'

/** Both devices hold the trashed note `n1`, tagged "x" (`t1`) and "y" (`t2`). */
beforeEach(async () => {
  server = new FakeSyncServer()
  a = await createTestClient(server, 'device-a')
  b = await createTestClient(server, 'device-b')
  const { notebook, note } = sampleNote('n1', { trashed_at: testNow })
  await a.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
    { entity: 'tags', record: buildTag(ctx('t1'), 'x', 'mint') },
    { entity: 'tags', record: buildTag(ctx('t2'), 'y', 'rose') },
    { entity: 'note_tags', record: buildNoteTag(ctx('l1'), 'n1', 't1') },
    { entity: 'note_tags', record: buildNoteTag(ctx('l2'), 'n1', 't2') },
  ])
  await a.engine.runCycle()
  await b.engine.runCycle()
})
afterEach(async () => {
  await Promise.all([a.close(), b.close()])
})

async function deleteForeverOn(target: TestClient) {
  const removal = deleteNotesForever(
    await target.db.notes.toArray(),
    await target.db.note_tags.toArray(),
    later
  )
  await target.write([
    ...removal.notes.map((record) => ({ entity: 'notes' as const, record })),
    ...removal.noteTags.map((record) => ({ entity: 'note_tags' as const, record })),
  ])
  expect(await target.engine.runCycle()).toBe('synced')
}

const liveLinks = (rows: { id: string; deleted_at: string | null }[]) =>
  rows.filter((row) => row.deleted_at === null).map((row) => row.id)

/** One cycle to restore the links, the next one (run at once by the engine) to push them. */
async function settle(target: TestClient) {
  expect(await target.engine.runCycle()).toBe('synced')
  expect(await target.engine.runCycle()).toBe('synced')
  expect(await target.db.outbox.count()).toBe(0)
  expect(await target.db.sync_failures.count()).toBe(0)
}

test('a note deleted on A and modified on B comes back with its tags on both devices', async () => {
  await b.editNote('n1', { body: 'kept' })
  await deleteForeverOn(a)

  await settle(b)
  await a.engine.runCycle()

  expect(server.row('notes', 'n1')).toMatchObject({ deleted_at: null, body: 'kept' })
  expect(liveLinks(server.all('note_tags'))).toEqual(['l1', 'l2'])
  expect(liveLinks(await a.db.note_tags.toArray())).toEqual(['l1', 'l2'])
  expect(liveLinks(await b.db.note_tags.toArray())).toEqual(['l1', 'l2'])
})

test('links whose deletion was pulled before the conflict come back too', async () => {
  await b.editNote('n1', { body: 'kept' })
  await deleteForeverOn(a)
  // The push fails, the pull of the same cycle brings the deleted links.
  b.transport.faults.push(503)
  expect(await b.engine.runCycle()).toBe('failed')
  expect(liveLinks(await b.db.note_tags.toArray())).toEqual([])

  await settle(b)

  expect(liveLinks(server.all('note_tags'))).toEqual(['l1', 'l2'])
})

test('the link of a tag deleted meanwhile stays deleted, and so does the tag', async () => {
  await b.editNote('n1', { body: 'kept' })
  const removal = removeTag((await a.db.tags.get('t1')) as Tag, await a.db.note_tags.toArray(), later)
  await a.write([
    { entity: 'tags', record: removal.tag },
    ...removal.noteTags.map((record) => ({ entity: 'note_tags' as const, record })),
  ])
  await deleteForeverOn(a)

  await settle(b)

  expect(server.row('tags', 't1')?.deleted_at).not.toBeNull()
  expect(liveLinks(server.all('note_tags'))).toEqual(['l2'])
})

test('a tag removed on this device before the conflict is not put back', async () => {
  await b.editNote('n1', { body: 'kept' })
  const link = (await b.db.note_tags.get('l1')) as NoteTag
  await b.write([{ entity: 'note_tags', record: touch(link, { deleted_at: later }, later) }])
  await deleteForeverOn(a)

  await settle(b)

  expect(liveLinks(server.all('note_tags'))).toEqual(['l2'])
})

test('a tag removed elsewhere from a note that was not deleted stays removed', async () => {
  await b.editNote('n1', { body: 'kept' })
  const link = (await a.db.note_tags.get('l1')) as NoteTag
  await a.write([{ entity: 'note_tags', record: touch(link, { deleted_at: later }, later) }])
  await a.engine.runCycle()
  b.transport.faults.push(503)
  await b.engine.runCycle()

  await settle(b)

  expect(liveLinks(server.all('note_tags'))).toEqual(['l2'])
  expect(await b.db.sync_state.get('note_links_to_restore')).toBeUndefined()
})
