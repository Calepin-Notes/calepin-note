import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { documentFullScreen, fullScreen, tauriFullScreen } from './full_screen'

const tauri = vi.hoisted(() => ({ isFullscreen: vi.fn(), setFullscreen: vi.fn() }))
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ isFullscreen: tauri.isFullscreen, setFullscreen: tauri.setFullscreen }),
}))

let element: Element | null = null

beforeEach(() => {
  vi.clearAllMocks()
  element = null
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element })
  document.exitFullscreen = vi.fn(async () => {
    element = null
  })
  document.documentElement.requestFullscreen = vi.fn(async () => {
    element = document.documentElement
  })
})
afterEach(() => vi.restoreAllMocks())

test('uses the Fullscreen API outside the desktop build', () => {
  expect(fullScreen()).toBe(documentFullScreen)
})

test('puts the page full screen and back', async () => {
  await documentFullScreen.set(true)
  expect(await documentFullScreen.isOn()).toBe(true)

  await documentFullScreen.set(false)

  expect(await documentFullScreen.isOn()).toBe(false)
  expect(document.exitFullscreen).toHaveBeenCalledOnce()
})

test('does not leave full screen when the page is not in it', async () => {
  await documentFullScreen.set(false)

  expect(document.exitFullscreen).not.toHaveBeenCalled()
})

test('asks the desktop window whether it is full screen', async () => {
  tauri.isFullscreen.mockResolvedValue(true)

  expect(await tauriFullScreen.isOn()).toBe(true)
})

test('puts the desktop window full screen and back', async () => {
  await tauriFullScreen.set(true)
  await tauriFullScreen.set(false)

  expect(tauri.setFullscreen.mock.calls).toEqual([[true], [false]])
})
