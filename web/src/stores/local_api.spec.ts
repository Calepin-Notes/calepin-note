import { afterEach, beforeEach, expect, test, vi } from 'vitest'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { startTestLibrary } from '@/test/library'
import { TEST_USER_ID } from '@/db/test_database'
import type { LocalApiNative } from '@/helpers/desktop_local_api'
import { defaultLocalApiPort } from '@/helpers/local_api_settings'
import { useLibraryStore } from './library'
import { useLocalApiStore } from './local_api'

beforeEach(async () => {
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

function fakeNative(): LocalApiNative {
  return {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    token: vi.fn(async () => 'token-1'),
    newToken: vi.fn(async () => 'token-2'),
    listen: vi.fn(async () => () => undefined),
    respond: vi.fn(async () => undefined),
  }
}

test('is off by default and unavailable until the native side is attached', () => {
  const localApi = useLocalApiStore()

  expect(localApi.settings).toEqual({ enabled: false, port: defaultLocalApiPort })
  expect(localApi.available).toBe(false)
  expect(localApi.state).toBe('stopped')
})

test('attaching keeps a server that is off stopped', async () => {
  const native = fakeNative()

  await useLocalApiStore().attach(native)

  expect(native.start).not.toHaveBeenCalled()
  expect(native.stop).toHaveBeenCalled()
})

test('turning it on starts the server on its port and remembers it for the account', async () => {
  const native = fakeNative()
  const localApi = useLocalApiStore()
  await localApi.attach(native)

  await localApi.setEnabled(true)

  expect(native.start).toHaveBeenCalledWith(defaultLocalApiPort)
  expect(localApi.state).toBe('running')
  expect(localStorage.getItem(`desktop.localApi.${TEST_USER_ID}`)).toContain('"enabled":true')
})

test('a new port restarts the server on it', async () => {
  const native = fakeNative()
  const localApi = useLocalApiStore()
  await localApi.attach(native)
  await localApi.setEnabled(true)

  await localApi.setPort(5000)

  expect(native.start).toHaveBeenLastCalledWith(5000)
})

test('reports a port in use', async () => {
  const native = fakeNative()
  vi.mocked(native.start).mockRejectedValue('port_in_use')
  const localApi = useLocalApiStore()
  await localApi.attach(native)

  await localApi.setEnabled(true)

  expect(localApi.state).toBe('failed')
  expect(localApi.failure).toBe('port_in_use')
})

test('a server turned on before starts again when the app attaches', async () => {
  localStorage.setItem(`desktop.localApi.${TEST_USER_ID}`, '{"enabled":true,"port":4100}')
  const native = fakeNative()

  await useLocalApiStore().attach(native)

  expect(native.start).toHaveBeenCalledWith(4100)
})

test('detaching stops the server and forgets the token', async () => {
  const native = fakeNative()
  const localApi = useLocalApiStore()
  await localApi.attach(native)
  await localApi.setEnabled(true)
  await localApi.loadToken()

  await localApi.detach()

  expect(native.stop).toHaveBeenCalled()
  expect(localApi.state).toBe('stopped')
  expect(localApi.token).toBeNull()
  expect(localApi.available).toBe(false)
})

test('reads and renews the token', async () => {
  const localApi = useLocalApiStore()
  await localApi.attach(fakeNative())

  await localApi.loadToken()
  expect(localApi.token).toBe('token-1')

  await localApi.regenerateToken()
  expect(localApi.token).toBe('token-2')
})

test('a refused new token brings the server back to the settings', async () => {
  const native = fakeNative()
  const localApi = useLocalApiStore()
  await localApi.attach(native)
  await localApi.setEnabled(true)
  vi.mocked(native.newToken).mockRejectedValue('keychain')
  vi.mocked(native.start).mockRejectedValue('bind_failed')

  await expect(localApi.regenerateToken()).rejects.toBe('keychain')

  expect(localApi.state).toBe('failed')
  expect(localApi.failure).toBe('bind_failed')
})
