import { afterEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { stubScreen } from '@/test/media'
import { withSetup } from '@/test/components'
import { currentScreen, useNarrowWindow, useScreen } from './useScreen'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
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

test.each([
  [599, 'phone', false],
  [600, 'tablet', true],
  [999, 'tablet', true],
  [1000, 'tablet', false],
  [1024, 'desktop', false],
] as const)('in the desktop app, a %i px wide window is a %s, narrow: %s', (width, expected, narrow) => {
  vi.stubEnv('MODE', 'desktop')
  stubScreen(width)

  const { result } = withSetup(() => ({ ...useScreen(), narrow: useNarrowWindow() }))

  expect(result.screen.value).toBe(expected)
  expect(currentScreen()).toBe(expected)
  expect(result.narrow.value).toBe(narrow)
})

test('the web never has narrow windows', () => {
  stubScreen(800)

  expect(withSetup(useNarrowWindow).result.value).toBe(false)
})
