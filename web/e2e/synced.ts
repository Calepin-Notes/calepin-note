import { expect, type Page } from '@playwright/test'

/** Changes this browser context still has to send: the outbox of its local databases. */
export function pendingChanges(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const settled = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const names = (await indexedDB.databases()).flatMap(({ name }) => (name ? [name] : []))
    const counts = await Promise.all(
      names.map(async (name) => {
        const db = await settled(indexedDB.open(name))
        try {
          if (!db.objectStoreNames.contains('outbox')) return 0
          return await settled(db.transaction('outbox').objectStore('outbox').count())
        } finally {
          db.close()
        }
      })
    )
    return counts.reduce((total, count) => total + count, 0)
  })
}

/**
 * Waits until every change made on this device is on the server (issue #375).
 *
 * The "Synced" text alone does not prove it: it is still on screen from the
 * previous sync when a change has just been written, and it shows before the
 * outbox is read when the app opens. The outbox itself tells: an entry enters
 * it in the transaction of the change and leaves it with the server's answer.
 *
 * Call it once the change is written on the device: the note says
 * `data-saved="true"`, or a list read from the local database shows it.
 */
export async function expectPushed(page: Page, { timeout = 20_000 } = {}): Promise<void> {
  await expect.poll(() => pendingChanges(page), { timeout, message: 'changes still to send' }).toBe(0)
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout })
}
