import { afterEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { stubScreen } from '@/test/media'
import { withSetup } from '@/test/components'
import { currentScreen, useScreen } from './useScreen'

afterEach(() => {
  vi.unstubAllGlobals()
})

test.each([
  [390, 'phone'],
  [767, 'phone'],
  [768, 'tablet'],
  [1023, 'tablet'],
  [1024, 'desktop'],
] as const)('classes a %i px wide screen as %s', (width, expected) => {
  stubScreen(width)

  const { result } = withSetup(useScreen)

  expect(result.screen.value).toBe(expected)
  expect(currentScreen()).toBe(expected)
})

test('follows a tablet turned to a phone width', async () => {
  const screen = stubScreen(900)
  const { result } = withSetup(useScreen)

  screen.resize(390)
  await nextTick()

  expect(result.isPhone.value).toBe(true)
})

test('tells a touch screen', () => {
  stubScreen(390, { coarse: true })

  const { result } = withSetup(useScreen)

  expect(result.coarsePointer.value).toBe(true)
})
