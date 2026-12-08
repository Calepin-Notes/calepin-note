/**
 * Runs `work` while holding a lock shared by every tab of this browser (Web
 * Locks API), so closing a stale server session and signing in never
 * interleave across tabs: they share one session cookie. Without the API
 * (old browsers, tests), `work` runs directly.
 */
export async function withSessionLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks
  if (!locks) return work()
  return locks.request('calepin-auth-session', work)
}
