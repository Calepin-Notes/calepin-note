import { afterEach, expect, test, vi } from 'vitest'
import { stubScreen } from '@/test/media'
import { withSetup } from '@/test/components'
import { useEditBar } from './useEditBar'

/** A visual viewport with an on-screen keyboard of `keyboard` pixels. */
function stubKeyboard(keyboard: number): void {
  const viewport = Object.assign(new EventTarget(), { height: 844 - keyboard, offsetTop: 0, scale: 1 })
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('innerHeight', 844)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('is on for a phone, and places the bar above the keyboard', () => {
  stubScreen(390, { coarse: true })
  stubKeyboard(300)

  const { result } = withSetup(useEditBar)

  expect(result.enabled.value).toBe(true)
  expect(result.bottom.value).toBe(300)
})

test('is on for a touch tablet only while its keyboard is out', () => {
  stubScreen(820, { coarse: true })
  stubKeyboard(0)
  expect(withSetup(useEditBar).result.enabled.value).toBe(false)

  stubKeyboard(320)
  expect(withSetup(useEditBar).result.enabled.value).toBe(true)
})

test('is off on a desktop', () => {
  stubScreen(1280)
  stubKeyboard(0)

  expect(withSetup(useEditBar).result.enabled.value).toBe(false)
})
