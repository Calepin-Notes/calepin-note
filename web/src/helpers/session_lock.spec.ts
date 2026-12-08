import { afterEach, expect, test, vi } from 'vitest'
import { withSessionLock } from './session_lock'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('runs the work directly without the Web Locks API', async () => {
  vi.stubGlobal('navigator', {})

  await expect(withSessionLock(async () => 'done')).resolves.toBe('done')
})

test('runs the work under the shared session lock', async () => {
  const request = vi.fn((_name: string, work: () => Promise<string>) => work())
  vi.stubGlobal('navigator', { locks: { request } })

  await expect(withSessionLock(async () => 'done')).resolves.toBe('done')
  expect(request).toHaveBeenCalledWith('calepin-auth-session', expect.any(Function))
})
