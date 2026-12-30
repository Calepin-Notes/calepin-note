import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadWithRetry, onLoadFailed, RETRY_DELAYS_MS } from './load_with_retry'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const interrupted = new TypeError('Failed to fetch dynamically imported module')

test('gives what loads at once, asked for once', async () => {
  const load = vi.fn().mockResolvedValue('page')

  await expect(loadWithRetry(load)).resolves.toBe('page')

  expect(load).toHaveBeenCalledTimes(1)
})

test('asks again for a file whose loading was interrupted', async () => {
  const load = vi.fn().mockRejectedValueOnce(interrupted).mockResolvedValue('page')

  const loaded = loadWithRetry(load)
  await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0] ?? 0)

  await expect(loaded).resolves.toBe('page')
  expect(load).toHaveBeenCalledTimes(2)
})

test('gives up after the last delay, with the last error', async () => {
  const last = new TypeError('Still nothing')
  const load = vi.fn().mockRejectedValue(interrupted)
  RETRY_DELAYS_MS.slice(1).forEach(() => load.mockRejectedValueOnce(interrupted))
  load.mockRejectedValueOnce(interrupted).mockRejectedValue(last)

  const loaded = expect(loadWithRetry(load)).rejects.toBe(last)
  await vi.runAllTimersAsync()

  await loaded
  expect(load).toHaveBeenCalledTimes(RETRY_DELAYS_MS.length + 1)
})

test('tells its listeners once every try is spent, and no more once they stop', async () => {
  const listener = vi.fn()
  const stop = onLoadFailed(listener)
  const fail = async () => {
    const loaded = expect(loadWithRetry(() => Promise.reject(interrupted))).rejects.toBe(interrupted)
    await vi.runAllTimersAsync()
    await loaded
  }

  await fail()
  expect(listener).toHaveBeenCalledOnce()
  stop()
  await fail()

  expect(listener).toHaveBeenCalledOnce()
})

test('says nothing of a file that loads in the end', async () => {
  const listener = vi.fn()
  const stop = onLoadFailed(listener)

  const loaded = loadWithRetry(vi.fn().mockRejectedValueOnce(interrupted).mockResolvedValue('page'))
  await vi.runAllTimersAsync()
  await loaded

  expect(listener).not.toHaveBeenCalled()
  stop()
})
