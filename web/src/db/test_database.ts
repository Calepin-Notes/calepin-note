import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { closeLocalDatabase, deleteLocalDatabase, openLocalDatabase } from './session'
import type { LocalDatabase } from './database'

export const TEST_USER_ID = '0190c0de-0000-7000-8000-000000000001'

/**
 * Fresh in-memory database for a test (fake-indexeddb).
 */
export async function freshTestDatabase(userId = TEST_USER_ID): Promise<LocalDatabase> {
  await deleteLocalDatabase(userId)
  return openLocalDatabase(userId)
}

export function closeTestDatabase(): void {
  closeLocalDatabase()
}

/**
 * What a newer version of the app does in another tab: opens the database one
 * version further (its upgrade included), over a connection of its own.
 */
export async function upgradeDatabase(name: string): Promise<Dexie> {
  const installed = await new Dexie(name).open()
  const version = installed.verno
  // Dexie drops the tables a version does not name.
  const tables = installed.tables.map(({ name: table, schema }) => [
    table,
    [schema.primKey, ...schema.indexes].map((index) => index.src).join(', '),
  ])
  installed.close()
  const newer = new Dexie(name)
  newer.version(version + 1).stores({ ...Object.fromEntries(tables), next_things: 'id' })
  return newer.open()
}
