import Dexie from 'dexie'
import { LocalDatabase } from './database'
import { localDatabaseName } from '@/helpers/local_database'

let current: LocalDatabase | null = null

/**
 * Opens (or reuses) the database of the signed-in user.
 */
export async function openLocalDatabase(userId: string): Promise<LocalDatabase> {
  if (current?.name === localDatabaseName(userId)) {
    return current
  }
  closeLocalDatabase()
  current = LocalDatabase.forUser(userId)
  await current.open()
  return current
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
