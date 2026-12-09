import { afterEach, expect, test, vi } from 'vitest'
import { withSetup } from '@/test/components'
import { useKeyboardInset } from './useKeyboardInset'

/** A visual viewport the test can shrink, like an on-screen keyboard opening. */
class FakeVisualViewport extends EventTarget {
  height = 844
  offsetTop = 0
  scale = 1

  change(
    next: { height?: number; offsetTop?: number; scale?: number },
    event: 'resize' | 'scroll' = 'resize'
  ): void {
    Object.assign(this, next)
    this.dispatchEvent(new Event(event))
  }
}

let viewport: FakeVisualViewport

function stubViewport(): void {
  viewport = new FakeVisualViewport()
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('innerHeight', 844)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('is zero while no keyboard is open', () => {
  stubViewport()

  const { result } = withSetup(useKeyboardInset)

  expect(result.value).toBe(0)
})

test('follows the keyboard opening and closing', () => {
  stubViewport()
  const { result } = withSetup(useKeyboardInset)

  viewport.change({ height: 500 })
  expect(result.value).toBe(344)

  viewport.change({ height: 844 })
  expect(result.value).toBe(0)
})

test('follows the visual viewport scrolling', () => {
  stubViewport()
  const { result } = withSetup(useKeyboardInset)
  viewport.change({ height: 500 })

  viewport.change({ offsetTop: 200 }, 'scroll')

  expect(result.value).toBe(144)
})

test('stays at zero while the page is pinch-zoomed, then measures again', () => {
  stubViewport()
  const { result } = withSetup(useKeyboardInset)

  viewport.change({ height: 422, scale: 2 })
  expect(result.value).toBe(0)

  viewport.change({ height: 500, scale: 1 })
  expect(result.value).toBe(344)
})

test('stops listening once its scope is gone', () => {
  stubViewport()
  const { result, wrapper } = withSetup(useKeyboardInset)

  wrapper.unmount()
  viewport.change({ height: 500 })

  expect(result.value).toBe(0)
})

test('stays at zero without a visual viewport', () => {
  vi.stubGlobal('visualViewport', undefined)

  const { result } = withSetup(useKeyboardInset)
  window.dispatchEvent(new Event('resize'))

  expect(result.value).toBe(0)
})
