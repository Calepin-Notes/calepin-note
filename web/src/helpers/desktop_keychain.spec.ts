import { beforeEach, expect, test, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

const { assistantKeysCommands, desktopKeychain, tauriKeychain } = await import('./desktop_keychain')

beforeEach(() => {
  invoke.mockReset()
})

test('reads the keys of an account through the load command', async () => {
  invoke.mockResolvedValue('{"anthropic":"sk"}')

  const saved = await tauriKeychain.load('user-1')

  expect(invoke).toHaveBeenCalledWith(assistantKeysCommands.load, { userId: 'user-1' })
  expect(saved).toBe('{"anthropic":"sk"}')
})

test('reads nothing when the keychain holds no keys', async () => {
  invoke.mockResolvedValue(null)

  expect(await tauriKeychain.load('user-1')).toBeNull()
})

test('saves and forgets the keys of an account', async () => {
  invoke.mockResolvedValue(undefined)

  await tauriKeychain.save('user-1', '{}')
  await tauriKeychain.clear('user-1')

  expect(invoke).toHaveBeenNthCalledWith(1, assistantKeysCommands.save, { userId: 'user-1', value: '{}' })
  expect(invoke).toHaveBeenNthCalledWith(2, assistantKeysCommands.clear, { userId: 'user-1' })
})

test('passes on the native error code', async () => {
  invoke.mockRejectedValue('no_keychain')

  const error: unknown = await tauriKeychain.load('user-1').catch((reason: unknown) => reason)

  expect(error).toBe('no_keychain')
})

test('gives no keychain in the web build', () => {
  expect(desktopKeychain()).toBeNull()
})

test.each(['desktop', 'mobile'])('gives the system keychain in the %s build', (mode) => {
  vi.stubEnv('MODE', mode)

  expect(desktopKeychain()).toBe(tauriKeychain)

  vi.unstubAllEnvs()
})
