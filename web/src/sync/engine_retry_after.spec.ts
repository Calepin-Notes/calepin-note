import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { syncTimings } from '@/helpers/sync_timing'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, sampleNote, type TestClient } from '@/test/sync_client'

/** A 429 says when to come back (docs/sync-protocol.md "Cycle", issue #16). */
let server: FakeSyncServer
let device: TestClient

beforeEach(async () => {
  server = new FakeSyncServer()
  device = await createTestClient(server, 'device-retry')
})
afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await device.close()
})

const tooMany = (retryAfterMs: number | null) =>
  new ApiError(429, 'E_TOO_MANY_REQUESTS', {}, {}, retryAfterMs)

/** Starts the engine on a simulated clock; answers when each request was sent. */
function start(method: 'pull' | 'push' = 'pull'): number[] {
  const sentAt: number[] = []
  const send = device.transport[method].bind(device.transport) as (...args: unknown[]) => Promise<never>
  device.transport[method] = (...args: unknown[]) => {
    sentAt.push(Date.now())
    return send(...args)
  }
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  device.engine.start()
  return sentAt
}

/** The engine reported the end of a cycle, with this problem. */
async function settled(problem: string | null) {
  await vi.waitFor(() => expect(device.statuses.at(-1)).toMatchObject({ syncing: false, problem }))
}

/** The simulated clock moves on in steps while a cycle does its real IndexedDB work. */
const slackMs = 10_000

/** Time between the two requests. */
function expectWait(sentAt: number[], ms: number) {
  expect(sentAt).toHaveLength(2)
  const waited = (sentAt[1] ?? 0) - (sentAt[0] ?? 0)
  expect(waited).toBeGreaterThanOrEqual(ms)
  expect(waited).toBeLessThan(ms + slackMs)
}

/** Lets the simulated clock run until `count` requests were sent, a minute at most. */
async function untilSent(sentAt: number[], count: number) {
  for (let elapsed = 0; sentAt.length < count && elapsed < 60_000; elapsed += 500) {
    await vi.advanceTimersByTimeAsync(500)
  }
}

test('waits what a 429 asks for, not the exponential delay', async () => {
  device.transport.faults.push(tooMany(42_000))
  const pulls = start()
  await settled('server')

  await untilSent(pulls, 2)

  expectWait(pulls, 42_000)
  await settled(null)
})

test('a 429 without the header keeps the exponential delay', async () => {
  device.transport.faults.push(tooMany(null))
  const pulls = start()
  await settled('server')

  await untilSent(pulls, 2)

  expectWait(pulls, syncTimings.backoffBaseMs)
})

test('coming back online or to the foreground does not cut the wait short', async () => {
  device.transport.faults.push(tooMany(42_000))
  const pulls = start()
  await settled('server')

  window.dispatchEvent(new Event('online'))
  document.dispatchEvent(new Event('visibilitychange'))
  device.engine.serverChanged()
  await untilSent(pulls, 2)

  expectWait(pulls, 42_000)
})

test('the wait asked for a push holds when the pull of the same cycle fails otherwise', async () => {
  const { notebook } = sampleNote('n1')
  await device.write([{ entity: 'notebooks', record: notebook }])
  device.transport.faults.push(tooMany(42_000), 503)
  const pushes = start('push')
  await settled('server')
  expect(device.transport.pullCalls).toBe(1)

  await untilSent(pushes, 2)

  expectWait(pushes, 42_000)
  await settled(null)
  expect(await device.db.outbox.count()).toBe(0)
})

test('"Sync now" still tries at once, and its success ends the wait', async () => {
  device.transport.faults.push(tooMany(200_000))
  const pulls = start()
  await settled('server')

  expect(await device.engine.syncNow()).toBe('synced')
  await untilSent(pulls, 3)

  expect((pulls[2] ?? 0) - (pulls[1] ?? 0)).toBeLessThan(syncTimings.intervalMs + slackMs)
})
