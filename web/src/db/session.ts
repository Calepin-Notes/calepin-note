import Dexie from 'dexie'
import { LocalDatabase } from './database'
import { localDatabaseName } from '@/helpers/local_database'
import { nativeOutboxBackup } from '@/helpers/native_outbox_backup'
import { keepOutbox, type OutboxKeeper } from './outbox_backup'

let current: LocalDatabase | null = null
/** Phone app only: copies the changes not sent yet to a file of the app. */
let keeper: OutboxKeeper | null = null
/** Settles once the last keeper stopped has written its file. */
let closing: Promise<void> = Promise.resolve()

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
 * In the phone app, changes the system erased before they were sent are back
 * in the database when this settles.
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
  const backup = nativeOutboxBackup()
  if (backup) {
    const opened = await keepOutbox(db, userId, backup)
    // Closed meanwhile: this database has nothing to keep any more.
    if (current === db) keeper = opened
    else await opened.stop()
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
  if (keeper) closing = keeper.stop()
  keeper = null
  current?.close()
  current = null
}

/**
 * Wipes the local data of a user (offered at logout, SPEC §5), the phone
 * app's copy of the changes not sent yet included.
 */
export async function deleteLocalDatabase(userId: string): Promise<void> {
  if (current?.name === localDatabaseName(userId)) {
    closeLocalDatabase()
  }
  await Dexie.delete(localDatabaseName(userId))
  // After the save under way, which would write the file again.
  await closing
  await nativeOutboxBackup()?.clear(userId)
}
