import Dexie from 'dexie'
import { LocalDatabase } from './database'
import { localDatabaseName } from '@/helpers/local_database'

let current: LocalDatabase | null = null

/** A newer version of the app upgraded the database: this one must not write to it. */
export class LocalDatabaseOutdatedError extends Error {
  constructor() {
    super('The local database belongs to a newer version of the app')
    this.name = 'LocalDatabaseOutdatedError'
  }
}

/**
 * Opens (or reuses) the database of the signed-in user. Dexie would open a
 * database upgraded by a newer version of the app and let this one write rows
 * in their old shape (issue #26): refused with `LocalDatabaseOutdatedError`.
 */
export async function openLocalDatabase(userId: string): Promise<LocalDatabase> {
  if (current?.name === localDatabaseName(userId)) {
    return current
  }
  closeLocalDatabase()
  const db = LocalDatabase.forUser(userId)
  current = db
  await db.open()
  // IndexedDB counts ten times Dexie's versions (its own repairs add units).
  if (Math.floor(db.backendDB().version / 10) > db.verno) {
    db.close()
    if (current === db) current = null
    throw new LocalDatabaseOutdatedError()
  }
  return db
}

/**
 * Database of the signed-in user; throws if none is open (programming error).
 */
export function useLocalDatabase(): LocalDatabase {
  if (!current) {
    throw new Error('Local database is not open')
  }
  return current
}

export function closeLocalDatabase(): void {
  current?.close()
  current = null
}

/**
 * Wipes the local data of a user (offered at logout, SPEC §5).
 */
export async function deleteLocalDatabase(userId: string): Promise<void> {
  if (current?.name === localDatabaseName(userId)) {
    closeLocalDatabase()
  }
  await Dexie.delete(localDatabaseName(userId))
}
