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

test('reads the bytes of an image, and nothing when it has no file', async () => {
  const bytes = Uint8Array.of(0, 255).buffer
  invoke.mockResolvedValueOnce(bytes).mockResolvedValueOnce(new ArrayBuffer(0))

  expect(await tauriOutboxBackup.loadImage('user-1', 'i1')).toBe(bytes)
  expect(await tauriOutboxBackup.loadImage('user-1', 'i2')).toBeNull()
  expect(invoke).toHaveBeenCalledWith(outboxBackupCommands.loadImage, { userId: 'user-1', id: 'i1' })
})

test('sends an image as one binary message: its head, then its bytes', async () => {
  await tauriOutboxBackup.saveImage('user-1', 'i1', Uint8Array.of(0, 255))

  const [command, message] = invoke.mock.calls[0] as [string, Uint8Array]
  const head = JSON.stringify({ userId: 'user-1', id: 'i1' })
  expect(command).toBe(outboxBackupCommands.saveImage)
  expect(new DataView(message.buffer).getUint32(0)).toBe(head.length)
  expect(new TextDecoder().decode(message.slice(4, 4 + head.length))).toBe(head)
  expect([...message.slice(4 + head.length)]).toEqual([0, 255])
})

test('prunes the images and gives those still there', async () => {
  invoke.mockResolvedValue(['i1'])

  expect(await tauriOutboxBackup.pruneImages('user-1', ['i1', 'i2'])).toEqual(['i1'])
  expect(invoke).toHaveBeenCalledWith(outboxBackupCommands.pruneImages, {
    userId: 'user-1',
    keep: ['i1', 'i2'],
  })
})

test('exists in the phone app only', () => {
  expect(nativeOutboxBackup()).toBeNull()
  vi.stubEnv('MODE', 'desktop')
  expect(nativeOutboxBackup()).toBeNull()
  vi.stubEnv('MODE', 'mobile')
  expect(nativeOutboxBackup()).toBe(tauriOutboxBackup)
})
