import { beforeEach, expect, test, vi } from 'vitest'
import { testEntry, testManifest } from '@/test/plugins'
import {
  isPluginEntry,
  isPluginManifest,
  pluginApproveFailure,
  pluginFilePath,
  tauriPlugins,
} from './desktop_plugins'

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  convertFileSrc: vi.fn(
    (path: string, protocol: string) => `${protocol}://localhost/${encodeURIComponent(path)}`
  ),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke, convertFileSrc: tauri.convertFileSrc }))

beforeEach(() => {
  vi.clearAllMocks()
})

test('lists the plugins through the app command', async () => {
  const entries = [testEntry('off'), { state: 'invalid', folder: 'x', reason: 'manifest_missing' }]
  tauri.invoke.mockResolvedValueOnce(entries)

  expect(await tauriPlugins.list()).toEqual(entries)
  expect(tauri.invoke).toHaveBeenCalledWith('plugins_list', undefined)
})

test('rejects a list of another shape', async () => {
  tauri.invoke.mockResolvedValueOnce([{ state: 'on' }])

  await expect(tauriPlugins.list()).rejects.toThrow()
})

test('approves with the fingerprint seen, revokes and opens the folder', async () => {
  tauri.invoke.mockResolvedValueOnce(testEntry('on'))

  await tauriPlugins.approve('word-count', 'fp')
  await tauriPlugins.revoke('word-count')
  await tauriPlugins.openDir()

  expect(tauri.invoke).toHaveBeenNthCalledWith(1, 'plugins_approve', { id: 'word-count', fingerprint: 'fp' })
  expect(tauri.invoke).toHaveBeenNthCalledWith(2, 'plugins_revoke', { id: 'word-count' })
  expect(tauri.invoke).toHaveBeenNthCalledWith(3, 'plugins_open_dir', undefined)
})

test('addresses a plugin file with its slashes kept, so relative imports stay in its folder', async () => {
  expect(await tauriPlugins.url('p', 'lib/a b.js')).toBe('userfiles://localhost/plugins/p/lib/a%20b.js')
})

test('encodes each segment of a file path', () => {
  expect(pluginFilePath('p', 'src/x#y.js')).toBe('p/src/x%23y.js')
})

test('checks the shape of each entry', () => {
  expect(isPluginEntry(testEntry('changed'))).toBe(true)
  expect(isPluginEntry({ state: 'incompatible', manifest: testManifest(), appVersion: '0.1.0' })).toBe(true)
  expect(isPluginEntry({ state: 'invalid', folder: 'x', reason: 'nope' })).toBe(false)
  expect(isPluginEntry({ state: 'other', manifest: testManifest(), fingerprint: 'x' })).toBe(false)
  expect(isPluginManifest({ ...testManifest(), author: 3 })).toBe(false)
})

test('tells why an approval was refused', () => {
  expect(pluginApproveFailure('changed')).toBe('changed')
  expect(pluginApproveFailure(new Error('x'))).toBe('unknown')
})
