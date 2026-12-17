import { beforeEach, expect, test, vi } from 'vitest'
import { isUserFilesInfo, tauriUserFiles } from './desktop_user_files'

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  convertFileSrc: vi.fn((path: string, protocol: string) => `${protocol}://localhost/${path}`),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke, convertFileSrc: tauri.convertFileSrc }))

beforeEach(() => {
  vi.clearAllMocks()
})

test('asks the native side which files are there', async () => {
  const info = { dir: '/Users/me/Library/Application Support/app', init: true, styles: false }
  tauri.invoke.mockResolvedValueOnce(info)

  expect(await tauriUserFiles.info()).toEqual(info)
  expect(tauri.invoke).toHaveBeenCalledWith('user_files_info')
})

test('rejects an answer of another shape', async () => {
  tauri.invoke.mockResolvedValueOnce({ dir: 1 })

  await expect(tauriUserFiles.info()).rejects.toThrow()
})

test('opens the folder through the app command', async () => {
  await tauriUserFiles.openDir()

  expect(tauri.invoke).toHaveBeenCalledWith('user_files_open_dir')
})

test('addresses a file through the scheme of the native side', async () => {
  expect(await tauriUserFiles.url('init.js')).toBe('userfiles://localhost/init.js')
  expect(tauri.convertFileSrc).toHaveBeenCalledWith('init.js', 'userfiles')
})

test('checks the shape of the info answer', () => {
  expect(isUserFilesInfo({ dir: '/x', init: false, styles: true })).toBe(true)
  expect(isUserFilesInfo({ dir: '/x', init: 'no', styles: true })).toBe(false)
  expect(isUserFilesInfo(null)).toBe(false)
})
