import { afterEach, expect, test, vi } from 'vitest'
import { accountArchiveName } from '@calepin/shared'
import { ApiError } from './errors'
import { exportApi } from './export'
import { resetDesktopCsrf } from './transport'

const nativeFetch = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-http', () => ({ fetch: nativeFetch }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  resetDesktopCsrf()
})

function zipResponse(headers: Record<string, string>) {
  return vi.fn(() =>
    Promise.resolve(new Response(new Uint8Array([0x50, 0x4b, 3, 4]), { status: 200, headers }))
  )
}

test('downloads the account archive with the session cookie', async () => {
  const fetch = zipResponse({
    'Content-Type': 'application/zip',
    'Content-Disposition': 'attachment; filename="calepin-notes-account-2026-12-12.zip"',
  })
  vi.stubGlobal('fetch', fetch)

  const archive = await exportApi.account()

  expect(fetch).toHaveBeenCalledWith(
    '/api/export',
    expect.objectContaining({ method: 'GET', credentials: 'same-origin' })
  )
  expect(archive.fileName).toBe('calepin-notes-account-2026-12-12.zip')
  expect(new Uint8Array(await archive.blob.arrayBuffer())).toEqual(new Uint8Array([0x50, 0x4b, 3, 4]))
})

test('names the archive itself when the server gives no name', async () => {
  vi.stubGlobal('fetch', zipResponse({ 'Content-Type': 'application/zip' }))
  const now = new Date(2026, 11, 12)

  expect((await exportApi.account(now)).fileName).toBe(accountArchiveName(now))
})

test('raises the rate limit as an ApiError', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ code: 'E_TOO_MANY_REQUESTS', message: 'x' }), { status: 429 })
      )
    )
  )

  await expect(exportApi.account()).rejects.toMatchObject({ status: 429, code: 'E_TOO_MANY_REQUESTS' })
})

test('raises a network failure as an ApiError with status 0', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('offline')))
  )

  const error = await exportApi.account().catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).isNetworkError).toBe(true)
})

test('desktop: downloads the binary archive through the native client', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  const response = new Response(new Uint8Array([0x50, 0x4b, 3, 4, 0xff]), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="calepin-notes-account-2026-12-15.zip"',
    },
  })
  vi.spyOn(response.headers, 'getSetCookie').mockReturnValue([])
  nativeFetch.mockResolvedValue(response)
  const webFetch = vi.fn()
  vi.stubGlobal('fetch', webFetch)

  const archive = await exportApi.account()

  expect(nativeFetch).toHaveBeenCalledWith(
    'https://notes.example.test/api/export',
    expect.objectContaining({ method: 'GET' })
  )
  expect(webFetch).not.toHaveBeenCalled()
  expect(archive.fileName).toBe('calepin-notes-account-2026-12-15.zip')
  expect(new Uint8Array(await archive.blob.arrayBuffer())).toEqual(new Uint8Array([0x50, 0x4b, 3, 4, 0xff]))
})
