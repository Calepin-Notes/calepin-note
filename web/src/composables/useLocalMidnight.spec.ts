import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { withSetup } from '@/test/components'
import { useLocalMidnight } from './useLocalMidnight'

const onNewDay = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  onNewDay.mockReset()
})

test('calls at each local midnight, until unmounted', () => {
  const { wrapper } = withSetup(() => useLocalMidnight(onNewDay))

  vi.advanceTimersByTime(999)
  expect(onNewDay).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(onNewDay).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(24 * 3_600_000)
  expect(onNewDay).toHaveBeenCalledTimes(2)

  wrapper.unmount()
  vi.advanceTimersByTime(48 * 3_600_000)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(onNewDay).toHaveBeenCalledTimes(2)
})

test('calls when the page is back on screen, and plans the next midnight from then', () => {
  const { wrapper } = withSetup(() => useLocalMidnight(onNewDay))
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(onNewDay).not.toHaveBeenCalled()

  // The device slept through midnight: its timer has not run.
  vi.setSystemTime(new Date(2027, 0, 1, 23, 0))
  visibility.mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(onNewDay).toHaveBeenCalledTimes(1)

  vi.advanceTimersByTime(3_600_000)
  expect(onNewDay).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})
