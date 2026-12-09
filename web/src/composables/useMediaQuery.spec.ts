import { afterEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { stubScreen } from '@/test/media'
import { withSetup } from '@/test/components'
import { matchesNow, useMediaQuery } from './useMediaQuery'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('tells whether a media query matches', () => {
  stubScreen(800)

  const { result } = withSetup(() => useMediaQuery('(min-width: 48rem)'))

  expect(result.value).toBe(true)
})

test('follows a change of the screen', async () => {
  const screen = stubScreen(800)
  const { result } = withSetup(() => useMediaQuery('(min-width: 48rem)'))

  screen.resize(390)
  await nextTick()

  expect(result.value).toBe(false)
})

test('stops listening once its scope is gone', () => {
  const screen = stubScreen(800)
  const { result, wrapper } = withSetup(() => useMediaQuery('(min-width: 48rem)'))

  wrapper.unmount()
  screen.resize(390)

  expect(result.value).toBe(true)
})

test('does not match without matchMedia', () => {
  vi.stubGlobal('matchMedia', undefined)

  const { result } = withSetup(() => useMediaQuery('(min-width: 48rem)'))

  expect(result.value).toBe(false)
  expect(matchesNow('(min-width: 48rem)')).toBe(false)
})

test('answers a one-off question', () => {
  stubScreen(390)

  expect(matchesNow('(min-width: 48rem)')).toBe(false)
})
