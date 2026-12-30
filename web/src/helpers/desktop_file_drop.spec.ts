import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { fakeFileDrop } from '@/test/file_drag'
import { desktopFileDrop, nativeImageFiles, tauriFileDrop } from './desktop_file_drop'

const tauri = vi.hoisted(() => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke }))

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function onSystem(userAgent: string): void {
  vi.stubGlobal('navigator', { userAgent })
}

test('lists the drop, then reads a file by its number', async () => {
  const entries = [{ item: 0, path: 'a.md', kind: 'file', id: 3, size: 2, modified: 0 }]
  tauri.invoke.mockResolvedValueOnce(entries).mockResolvedValueOnce(new ArrayBuffer(2))

  expect(await tauriFileDrop.take({ intoFolders: true })).toEqual(entries)
  expect((await tauriFileDrop.read(3)).byteLength).toBe(2)
  expect(tauri.invoke.mock.calls).toEqual([
    ['take_dropped_files', { intoFolders: true }],
    ['read_dropped_file', { id: 3 }],
  ])
})

test('is there in the desktop app on Linux only', () => {
  onSystem('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15')
  expect(desktopFileDrop()).toBeNull()

  vi.stubEnv('MODE', 'desktop')
  expect(desktopFileDrop()).toBe(tauriFileDrop)
  onSystem('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15')
  expect(desktopFileDrop()).toBeNull()
  onSystem('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36')
  expect(desktopFileDrop()).toBeNull()
})

test('gives the editor the dropped images, typed, and leaves the rest unread', async () => {
  const native = fakeFileDrop({ 'cat.PNG': 'pixels', 'notes.md': 'text' })

  const files = await nativeImageFiles(native)

  expect(files.map((file) => [file.name, file.type])).toEqual([['cat.PNG', 'image/png']])
  expect(await files[0]?.text()).toBe('pixels')
  expect(native.take).toHaveBeenCalledWith({ intoFolders: false })
  expect(native.read).toHaveBeenCalledTimes(1)
})

test('names what is not an image without reading it', async () => {
  const native = fakeFileDrop({ 'notes.md': 'text', 'Work.png': { kind: 'folder' } })

  const files = await nativeImageFiles(native)

  expect(files.map((file) => [file.name, file.type])).toEqual([
    ['notes.md', ''],
    ['Work.png', ''],
  ])
  expect(native.read).not.toHaveBeenCalled()
})

test('gives an image that cannot be read as an empty one', async () => {
  const native = fakeFileDrop({ 'gone.png': { kind: 'unreadable' }, 'changed.png': new Error('changed') })

  const files = await nativeImageFiles(native)

  expect(files.map((file) => [file.name, file.size])).toEqual([
    ['gone.png', 0],
    ['changed.png', 0],
  ])
})

test('gives nothing when the native side fails', async () => {
  const native = fakeFileDrop({})
  native.take.mockRejectedValue(new Error('not allowed'))

  expect(await nativeImageFiles(native)).toEqual([])
})
