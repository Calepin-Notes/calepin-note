import { expect, test, vi } from 'vitest'
import { abortError, untilAborted } from './abort'

const never = () => new Promise<string>(() => undefined)

test('gives the reason of the abort, or an AbortError without one', () => {
  expect(abortError(AbortSignal.abort('stop'))).toBe('stop')
  expect(abortError({ reason: undefined } as AbortSignal)).toMatchObject({ name: 'AbortError' })
})

test('passes the result and the failure through', async () => {
  const { signal } = new AbortController()

  await expect(untilAborted(Promise.resolve('done'), signal)).resolves.toBe('done')
  await expect(untilAborted(Promise.reject(new Error('no')), signal)).rejects.toThrow('no')
  await expect(untilAborted(Promise.resolve('done'), null)).resolves.toBe('done')
})

test('rejects as soon as the signal aborts', async () => {
  const controller = new AbortController()
  const waiting = untilAborted(never(), controller.signal)

  controller.abort(new Error('too slow'))

  await expect(waiting).rejects.toThrow('too slow')
})

test('rejects at once when the signal has already aborted', async () => {
  await expect(untilAborted(never(), AbortSignal.abort(new Error('too slow')))).rejects.toThrow('too slow')
})

test('stops listening to the signal once settled', async () => {
  const { signal } = new AbortController()
  const removed = vi.spyOn(signal, 'removeEventListener')

  await untilAborted(Promise.resolve('done'), signal)

  await vi.waitFor(() => expect(removed).toHaveBeenCalledWith('abort', expect.any(Function)))
})
