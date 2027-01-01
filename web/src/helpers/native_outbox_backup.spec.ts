import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

const { nativeOutboxBackup, outboxBackupCommands, tauriOutboxBackup } = await import('./native_outbox_backup')

beforeEach(() => {
  invoke.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
})

test('reads the file of an account', async () => {
  invoke.mockResolvedValue('{}')

  expect(await tauriOutboxBackup.load('user-1')).toBe('{}')
  expect(invoke).toHaveBeenCalledWith(outboxBackupCommands.load, { userId: 'user-1' })
})

test('reads nothing when there is no file', async () => {
  invoke.mockResolvedValue(null)

  expect(await tauriOutboxBackup.load('user-1')).toBeNull()
})

test('saves and erases the file of an account', async () => {
  await tauriOutboxBackup.save('user-1', '{}')
  await tauriOutboxBackup.clear('user-1')

  expect(invoke).toHaveBeenNthCalledWith(1, outboxBackupCommands.save, { userId: 'user-1', value: '{}' })
  expect(invoke).toHaveBeenNthCalledWith(2, outboxBackupCommands.clear, { userId: 'user-1' })
})

test('exists in the phone app only', () => {
  expect(nativeOutboxBackup()).toBeNull()
  vi.stubEnv('MODE', 'desktop')
  expect(nativeOutboxBackup()).toBeNull()
  vi.stubEnv('MODE', 'mobile')
  expect(nativeOutboxBackup()).toBe(tauriOutboxBackup)
})
