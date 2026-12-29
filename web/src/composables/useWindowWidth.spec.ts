import { afterEach, expect, test, vi } from 'vitest'
import { withSetup } from '@/test/components'
import { useWindowWidth } from './useWindowWidth'

afterEach(() => {
  vi.unstubAllGlobals()
})

function resizeTo(width: number): void {
  vi.stubGlobal('innerWidth', width)
  window.dispatchEvent(new Event('resize'))
}

test('follows the width of the window until its scope ends', () => {
  vi.stubGlobal('innerWidth', 900)
  const { result, wrapper } = withSetup(useWindowWidth)
  expect(result.value).toBe(900)

  resizeTo(640)
  expect(result.value).toBe(640)

  wrapper.unmount()
  resizeTo(1200)
  expect(result.value).toBe(640)
})
