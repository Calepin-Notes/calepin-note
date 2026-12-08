/** The part of the Web Locks API the engine needs (injectable in tests). */
export interface LockManagerLike {
  request<T>(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown) => Promise<T>): Promise<T>
}

export type LockOutcome<T> = { acquired: true; value: T } | { acquired: false }

/** Locks held by this tab, the fallback when Web Locks is unavailable. */
const heldInTab = new Set<string>()

function browserLocks(): LockManagerLike | null {
  return (globalThis.navigator?.locks as LockManagerLike | undefined) ?? null
}

async function runInTab<T>(name: string, work: () => Promise<T>): Promise<LockOutcome<T>> {
  if (heldInTab.has(name)) return { acquired: false }
  heldInTab.add(name)
  try {
    return { acquired: true, value: await work() }
  } finally {
    heldInTab.delete(name)
  }
}

/**
 * Runs `work` only if nobody holds the lock `name` (all tabs with Web
 * Locks, this tab otherwise); never waits for it (`ifAvailable`).
 */
export async function withExclusiveLock<T>(
  name: string,
  work: () => Promise<T>,
  locks: LockManagerLike | null = browserLocks()
): Promise<LockOutcome<T>> {
  if (!locks) return runInTab(name, work)
  return locks.request(name, { ifAvailable: true }, async (lock): Promise<LockOutcome<T>> => {
    if (!lock) return { acquired: false }
    return runInTab(name, work)
  })
}
