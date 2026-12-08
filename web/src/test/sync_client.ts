import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { formatDayStamp, type Note } from '@calepin/shared'
import { LocalDatabase } from '@/db/database'
import { runWrite, type EntityWrite } from '@/db/writes'
import { buildNote, buildNotebook, touch } from '@/helpers/entities'
import { SyncEngine, type SyncEngineOptions, type SyncStatus } from '@/sync/engine'
import { FakeTransport, type FakeSyncServer } from './fake_sync_server'

export const testNow = '2026-12-08T10:00:00.000Z'

/** One device of the test user: its own database, engine and transport. */
export interface TestClient {
  name: string
  db: LocalDatabase
  engine: SyncEngine
  transport: FakeTransport
  statuses: SyncStatus[]
  write(writes: readonly EntityWrite[]): Promise<void>
  editNote(id: string, changes: Partial<Note>): Promise<void>
  close(): Promise<void>
}

/**
 * Opens a fresh device database synced with `server`.
 */
export async function createTestClient(
  server: FakeSyncServer,
  name: string,
  options: Partial<SyncEngineOptions> = {}
): Promise<TestClient> {
  await Dexie.delete(name)
  const db = new LocalDatabase(name)
  await db.open()
  const transport = new FakeTransport(server)
  const statuses: SyncStatus[] = []
  const engine = new SyncEngine({
    db,
    userId: name,
    transport,
    copyTitle: (title, now) => `${title} (conflict on ${formatDayStamp(now)})`,
    onStatus: (status) => statuses.push(status),
    locks: null,
    ...options,
  })
  return {
    name,
    db,
    engine,
    transport,
    statuses,
    write: (writes) => runWrite(db, (tx) => tx.put(writes)),
    editNote: (id, changes) =>
      runWrite(db, async (tx) => {
        const note = await tx.get('notes', id)
        if (note) await tx.put([{ entity: 'notes', record: touch(note, changes, new Date().toISOString()) }])
      }),
    close: async () => {
      await engine.stop()
      db.close()
      await Dexie.delete(name)
    },
  }
}

/** A notebook and a note, as written by a device. */
export function sampleNote(id: string, fields: Partial<Note> = {}) {
  const notebook = buildNotebook({ userId: 'u', id: `${id}-nb`, now: testNow }, { name: 'Inbox', parentId: null, position: 1 })
  const note = { ...buildNote({ userId: 'u', id, now: testNow }, { notebookId: notebook.id }), ...fields }
  return { notebook, note }
}
