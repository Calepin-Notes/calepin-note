import { afterEach, expect, test, vi } from 'vitest'
import { whenIdle } from './idle'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('runs the callback on the next task without requestIdleCallback', () => {
  vi.useFakeTimers()
  const callback = vi.fn()

  whenIdle(callback)
  expect(callback).not.toHaveBeenCalled()
  vi.runAllTimers()

  expect(callback).toHaveBeenCalledOnce()
})

test('cancels the callback before it runs', () => {
  vi.useFakeTimers()
  const callback = vi.fn()

  whenIdle(callback)()
  vi.runAllTimers()

  expect(callback).not.toHaveBeenCalled()
})

test('uses requestIdleCallback with a deadline when the browser has it', () => {
  const request = vi.fn((run: () => void) => {
    run()
    return 7
  })
  const cancel = vi.fn()
  vi.stubGlobal('requestIdleCallback', request)
  vi.stubGlobal('cancelIdleCallback', cancel)
  const callback = vi.fn()

  whenIdle(callback, 100)()

  expect(callback).toHaveBeenCalledOnce()
  expect(request).toHaveBeenCalledWith(expect.any(Function), { timeout: 100 })
  expect(cancel).toHaveBeenCalledWith(7)
})
