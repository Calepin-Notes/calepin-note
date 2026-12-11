import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TimeoutError, withTimeout } from './timeout'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('resolves with the value when the promise settles in time', async () => {
  const result = withTimeout(Promise.resolve('done'), 1000)

  await expect(result).resolves.toBe('done')
  expect(vi.getTimerCount()).toBe(0)
})

test('rejects with the error of the promise when it fails in time', async () => {
  const failure = new Error('boom')

  await expect(withTimeout(Promise.reject(failure), 1000)).rejects.toBe(failure)
  expect(vi.getTimerCount()).toBe(0)
})

test('rejects with a TimeoutError when the promise never settles', async () => {
  const result = withTimeout(new Promise<void>(() => undefined), 1000)
  const assertion = expect(result).rejects.toBeInstanceOf(TimeoutError)

  await vi.advanceTimersByTimeAsync(1000)

  await assertion
})
