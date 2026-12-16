import { beforeEach, expect, test, vi } from 'vitest'
import { desktopLocalApi, localApiFailure, tauriLocalApi } from './desktop_local_api'

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  listen: vi.fn(),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke }))
vi.mock('@tauri-apps/api/event', () => ({ listen: tauri.listen }))

beforeEach(() => {
  vi.clearAllMocks()
})

test('has no local server outside the desktop build', () => {
  expect(desktopLocalApi()).toBeNull()
})

test('starts and stops the server through the app commands', async () => {
  await tauriLocalApi.start(4000)
  await tauriLocalApi.stop()

  expect(tauri.invoke).toHaveBeenNthCalledWith(1, 'local_api_start', { port: 4000 })
  expect(tauri.invoke).toHaveBeenNthCalledWith(2, 'local_api_stop', undefined)
})

test('reads and renews the token', async () => {
  tauri.invoke.mockResolvedValueOnce('old').mockResolvedValueOnce('new')

  expect(await tauriLocalApi.token()).toBe('old')
  expect(await tauriLocalApi.newToken()).toBe('new')
  expect(tauri.invoke).toHaveBeenLastCalledWith('local_api_new_token', undefined)
})

test('hands each request to the handler and sends the answer back', async () => {
  const handler = vi.fn()
  const request = { id: 7, method: 'GET', path: '/v1/tags', query: '', body: '' }
  tauri.listen.mockImplementation(async (_event: string, callback: (event: unknown) => void) => {
    callback({ payload: request })
    return () => undefined
  })

  await tauriLocalApi.listen(handler)
  await tauriLocalApi.respond(7, { status: 200, body: '{}' })

  expect(tauri.listen).toHaveBeenCalledWith('local-api:request', expect.any(Function))
  expect(handler).toHaveBeenCalledWith(request)
  expect(tauri.invoke).toHaveBeenCalledWith('local_api_respond', {
    answer: { id: 7, status: 200, body: '{}' },
  })
})

test('names the failure of a start', () => {
  expect(localApiFailure('port_in_use')).toBe('port_in_use')
  expect(localApiFailure(new Error('boom'))).toBe('unknown')
})
