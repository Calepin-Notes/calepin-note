import { beforeEach, expect, test, vi } from 'vitest'
import { desktopWindows, tauriWindows } from './desktop_window'

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  label: 'main',
  setTitle: vi.fn(),
  close: vi.fn(),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke }))
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ label: tauri.label, setTitle: tauri.setTitle, close: tauri.close }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  tauri.label = 'main'
})

test('has no native windows outside the desktop build', () => {
  expect(desktopWindows()).toBeNull()
})

test('opens a note window through the app command', async () => {
  await tauriWindows.openNote('note-1')

  expect(tauri.invoke).toHaveBeenCalledWith('open_note_window', { noteId: 'note-1' })
})

test('tells the main window from a note window', async () => {
  expect(await tauriWindows.isMain()).toBe(true)

  tauri.label = 'note-abc'

  expect(await tauriWindows.isMain()).toBe(false)
})

test('names and closes the current window', async () => {
  await tauriWindows.setTitle('Groceries')
  await tauriWindows.close()

  expect(tauri.setTitle).toHaveBeenCalledWith('Groceries')
  expect(tauri.close).toHaveBeenCalledOnce()
})
