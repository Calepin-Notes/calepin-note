/**
 * Persistent storage (SPEC §7): asks the browser not to evict the local
 * database under storage pressure. Every function tolerates the Storage
 * API being absent (older browsers, insecure contexts) or failing.
 */
export type PersistenceState = 'granted' | 'denied' | 'unsupported'

/** The part of `navigator.storage` the app uses; each method may be missing. */
export interface StorageManagerLike {
  persisted?: () => Promise<boolean>
  persist?: () => Promise<boolean>
  estimate?: () => Promise<StorageEstimate>
}

export interface StorageUsage {
  usage: number
  quota: number
}

/** Set once the first-launch request was made: Firefox prompts, never twice. */
export const PERSIST_REQUESTED_KEY = 'storage.persistRequested'

export function storageManager(
  nav: Navigator | undefined = globalThis.navigator
): StorageManagerLike | undefined {
  return nav?.storage
}

function stateOf(persisted: boolean): PersistenceState {
  return persisted ? 'granted' : 'denied'
}

/** Whether the storage is already persistent, without asking. */
export async function readPersistence(storage: StorageManagerLike | undefined): Promise<PersistenceState> {
  if (!storage?.persisted) return 'unsupported'
  try {
    return stateOf(await storage.persisted())
  } catch {
    return 'unsupported'
  }
}

/** Asks for persistent storage (may prompt in some browsers). */
export async function requestPersistence(storage: StorageManagerLike | undefined): Promise<PersistenceState> {
  if (!storage?.persist) return 'unsupported'
  try {
    return stateOf(await storage.persist())
  } catch {
    return 'denied'
  }
}

/**
 * First launch: asks once per device, only when the storage is not
 * persistent yet; later launches just read the state (the settings page
 * offers to ask again).
 */
export async function requestPersistenceOnce(
  storage: StorageManagerLike | undefined,
  flags: Storage
): Promise<PersistenceState> {
  const current = await readPersistence(storage)
  if (current !== 'denied' || flags.getItem(PERSIST_REQUESTED_KEY) !== null) return current
  flags.setItem(PERSIST_REQUESTED_KEY, '1')
  return requestPersistence(storage)
}

/** Bytes used and available for this origin, or null when unknown. */
export async function readStorageUsage(
  storage: StorageManagerLike | undefined
): Promise<StorageUsage | null> {
  if (!storage?.estimate) return null
  try {
    const { usage, quota } = await storage.estimate()
    return usage === undefined || quota === undefined ? null : { usage, quota }
  } catch {
    return null
  }
}
