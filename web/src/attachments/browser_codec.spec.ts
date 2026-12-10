import { afterEach, expect, test, vi } from 'vitest'
import { browserImageCodec } from './browser_codec'

const image = { width: 10, height: 10, bitmap: { close: vi.fn() } }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function offscreen(results: Record<string, Blob>, context: unknown = {}) {
  const convertToBlob = vi.fn(
    async ({ type }: { type: string }) => results[type] ?? new Blob([], { type: 'image/png' })
  )
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext = () => context
      convertToBlob = convertToBlob
    }
  )
  return convertToBlob
}

const draw = () => ({ drawImage: vi.fn() })

test('encodes as WebP with OffscreenCanvas', async () => {
  const webp = new Blob(['w'], { type: 'image/webp' })
  const convert = offscreen({ 'image/webp': webp }, draw())

  expect(await browserImageCodec.encode(image, 5, 5, 0.8)).toBe(webp)
  expect(convert).toHaveBeenCalledTimes(1)
})

test('falls back to JPEG when the browser cannot encode WebP', async () => {
  const jpeg = new Blob(['j'], { type: 'image/jpeg' })
  const convert = offscreen({ 'image/jpeg': jpeg }, draw())

  expect(await browserImageCodec.encode(image, 5, 5, 0.8)).toBe(jpeg)
  expect(convert.mock.calls.map((call) => call[0].type)).toEqual(['image/webp', 'image/jpeg'])
})

test('fails when no 2D context is available', async () => {
  offscreen({}, null)

  await expect(browserImageCodec.encode(image, 5, 5, 0.8)).rejects.toThrow('No 2D context')
})

test('refuses something that is not a decoded bitmap', async () => {
  await expect(browserImageCodec.encode({ width: 1, height: 1 }, 1, 1, 0.8)).rejects.toThrow(
    'Not a decoded bitmap'
  )
})

function domCanvas(toBlob: (callback: (blob: Blob | null) => void, type: string) => void, context: unknown) {
  vi.stubGlobal('OffscreenCanvas', undefined)
  const canvas = { width: 0, height: 0, getContext: () => context, toBlob }
  vi.spyOn(document, 'createElement').mockReturnValue(canvas as unknown as HTMLCanvasElement)
}

test('uses a DOM canvas when OffscreenCanvas is missing, with the same JPEG fallback', async () => {
  const jpeg = new Blob(['j'], { type: 'image/jpeg' })
  domCanvas(
    (callback, type) => callback(type === 'image/jpeg' ? jpeg : new Blob([], { type: 'image/png' })),
    draw()
  )

  expect(await browserImageCodec.encode(image, 5, 5, 0.8)).toBe(jpeg)
})

test('fails when the DOM canvas has no 2D context', async () => {
  domCanvas(vi.fn(), null)

  await expect(browserImageCodec.encode(image, 5, 5, 0.8)).rejects.toThrow('No 2D context')
})

test('fails when the DOM canvas hands back no blob', async () => {
  domCanvas((callback) => callback(null), draw())

  await expect(browserImageCodec.encode(image, 5, 5, 0.8)).rejects.toThrow('Encoding failed')
})
