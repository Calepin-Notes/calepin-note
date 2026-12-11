import { afterEach, expect, test, vi } from 'vitest'
import { withSetup } from '@/test/components'
import { useOnline } from './useOnline'

afterEach(() => vi.restoreAllMocks())

function setOnline(online: boolean): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

test('tells whether the device is online', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

  const { result } = withSetup(() => useOnline())

  expect(result.value).toBe(false)
})

test('follows the network going away and coming back', () => {
  const { result } = withSetup(() => useOnline())

  setOnline(false)
  expect(result.value).toBe(false)

  setOnline(true)
  expect(result.value).toBe(true)
})

test('stops listening once its scope is gone', () => {
  const { result, wrapper } = withSetup(() => useOnline())
  wrapper.unmount()

  setOnline(false)

  expect(result.value).toBe(true)
})
