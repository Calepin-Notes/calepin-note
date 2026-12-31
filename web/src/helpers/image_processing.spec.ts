import { describe, expect, test, vi } from 'vitest'
import { maxAttachmentBytes, maxAttachmentFilenameLength } from '@calepin/shared'
import { gifBytes, pngHeader } from '@/test/image_bytes'
import {
  altFromFilename,
  attachmentFilename,
  fitWithin,
  ImageRejectedError,
  processImage,
  qualitySteps,
  type ImageCodec,
} from './image_processing'

function file(type: string, size: number): Blob {
  return new Blob([new Uint8Array(size)], { type })
}

/** A blob starting with a real GIF signature. */
function gif(size: number, type = 'image/gif'): Blob {
  return new Blob([new TextEncoder().encode('GIF89a'), new Uint8Array(size)], { type })
}

/** A PNG signature followed by an `eXIf` chunk name, as a camera's GPS data would be stored. */
function pngWithExif(): Blob {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  const chunk = [0, 0, 0, 4, ...new TextEncoder().encode('eXIf'), 1, 2, 3, 4, 0, 0, 0, 0]
  return new Blob([new Uint8Array([...signature, ...chunk])], { type: 'image/png' })
}

function codec(
  width: number,
  height: number,
  encodedSizes: number[] = [10]
): ImageCodec & { encode: ReturnType<typeof vi.fn> } {
  let call = 0
  return {
    decode: vi.fn().mockResolvedValue({ width, height }),
    // The last size repeats once the list is used up.
    encode: vi
      .fn()
      .mockImplementation(async () =>
        file('image/webp', encodedSizes[Math.min(call++, encodedSizes.length - 1)] ?? 10)
      ),
  }
}

describe('fitWithin', () => {
  test('keeps a small image as is', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })

  test('scales the longest side down to 1600 keeping the ratio', () => {
    expect(fitWithin(3200, 1600)).toEqual({ width: 1600, height: 800 })
    expect(fitWithin(1000, 4000)).toEqual({ width: 400, height: 1600 })
  })

  test('never gives a zero side', () => {
    expect(fitWithin(100000, 1)).toEqual({ width: 1600, height: 1 })
  })
})

describe('processImage', () => {
  test('rejects a file that is not an image', async () => {
    await expect(processImage(file('application/pdf', 10), codec(10, 10))).rejects.toMatchObject({
      reason: 'not_image',
    })
  })

  test('rejects SVG', async () => {
    const error = await processImage(file('image/svg+xml', 10), codec(10, 10)).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ImageRejectedError)
    expect(error).toMatchObject({ reason: 'unsupported' })
  })

  test('rejects bytes the browser cannot decode', async () => {
    const failing: ImageCodec = { decode: () => Promise.reject(new Error('bad')), encode: vi.fn() }

    await expect(processImage(file('image/png', 10), failing)).rejects.toMatchObject({ reason: 'unreadable' })
  })

  test('rejects an image decoded with no size', async () => {
    await expect(processImage(file('image/png', 10), codec(0, 0))).rejects.toMatchObject({
      reason: 'unreadable',
    })
  })

  test('re-encodes a small PNG so that its EXIF chunk is dropped', async () => {
    const tools = codec(800, 600)

    const result = await processImage(pngWithExif(), tools)

    expect(result.reencoded).toBe(true)
    expect(tools.encode).toHaveBeenCalled()
    expect(result.blob.type).toBe('image/webp')
  })

  test('re-encodes a small WebP so that its metadata is dropped', async () => {
    const tools = codec(100, 100)

    const result = await processImage(file('image/webp', 500), tools)

    expect(result.reencoded).toBe(true)
    expect(tools.encode).toHaveBeenCalled()
  })

  test('keeps a small GIF as is so that it stays animated', async () => {
    const source = gif(1000)

    const result = await processImage(source, codec(100, 100))

    expect(result.blob).toBe(source)
    expect(result.reencoded).toBe(false)
  })

  test('recognises a GIF by its bytes, not by its declared type', async () => {
    const result = await processImage(gif(1000, 'image/png'), codec(100, 100))

    expect(result.reencoded).toBe(false)
    expect(result.blob.type).toBe('image/gif')
  })

  test('re-encodes a file declared as GIF whose bytes are not one', async () => {
    const tools = codec(100, 100)

    const result = await processImage(file('image/gif', 1000), tools)

    expect(result.reencoded).toBe(true)
    expect(tools.encode).toHaveBeenCalled()
  })

  test('re-encodes a JPEG declared as WebP', async () => {
    const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 0])], { type: 'image/webp' })
    const tools = codec(100, 100)

    expect((await processImage(jpeg, tools)).reencoded).toBe(true)
  })

  test('always re-encodes a small JPEG so that its EXIF and GPS data is dropped', async () => {
    const tools = codec(800, 600)

    const result = await processImage(file('image/jpeg', 5000), tools)

    expect(result.reencoded).toBe(true)
    expect(tools.encode).toHaveBeenCalled()
    expect(result.blob.type).toBe('image/webp')
  })

  test('refuses an oversized animated GIF instead of silently flattening it', async () => {
    const tools = codec(2000, 10)
    const animated = new Blob([gifBytes(2000, 10, 2)], { type: 'image/gif' })
    const heavy = new Blob([gifBytes(10, 10, 2), new Uint8Array(maxAttachmentBytes)], { type: 'image/gif' })

    await expect(processImage(animated, tools)).rejects.toMatchObject({ reason: 'animated_too_large' })
    await expect(processImage(heavy, tools)).rejects.toMatchObject({ reason: 'animated_too_large' })
    expect(tools.encode).not.toHaveBeenCalled()
  })

  test('re-encodes an oversized GIF that does not move', async () => {
    const wide = new Blob([gifBytes(2000, 10)], { type: 'image/gif' })
    const heavy = new Blob([gifBytes(10, 10), new Uint8Array(maxAttachmentBytes)], { type: 'image/gif' })

    expect(await processImage(wide, codec(2000, 10))).toMatchObject({
      width: 1600,
      height: 8,
      reencoded: true,
    })
    expect((await processImage(heavy, codec(10, 10))).blob.type).toBe('image/webp')
  })

  test('refuses an image whose header is above the pixel cap without decoding it', async () => {
    const tools = codec(100, 100)

    await expect(
      processImage(new Blob([pngHeader(10_000, 6000)], { type: 'image/png' }), tools)
    ).rejects.toMatchObject({ reason: 'too_large' })
    expect(tools.decode).not.toHaveBeenCalled()
  })

  test('refuses an image decoded above the pixel cap, whatever its header says, before encoding it', async () => {
    const close = vi.fn()
    const tools: ImageCodec = {
      decode: async () => ({ width: 10_000, height: 6_000, close }),
      encode: vi.fn(),
    }

    await expect(processImage(file('image/png', 1000), tools)).rejects.toMatchObject({ reason: 'too_large' })
    expect(tools.encode).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledTimes(1)
  })

  test('refuses an encoder result of a type the server does not accept', async () => {
    const tools: ImageCodec = {
      decode: async () => ({ width: 4000, height: 4000 }),
      encode: async () => file('image/bmp', 10),
    }

    await expect(processImage(file('image/png', 5_000_000), tools)).rejects.toMatchObject({
      reason: 'unsupported',
    })
  })

  test('accepts a JPEG result from an encoder that cannot write WebP', async () => {
    const tools: ImageCodec = {
      decode: async () => ({ width: 4000, height: 4000 }),
      encode: async () => file('image/jpeg', 10),
    }

    expect((await processImage(file('image/png', 5_000_000), tools)).blob.type).toBe('image/jpeg')
  })

  test('re-encodes a large image as WebP within 1600 px', async () => {
    const tools = codec(4000, 2000)

    const result = await processImage(file('image/jpeg', 3_000_000), tools)

    expect(result).toMatchObject({ width: 1600, height: 800, reencoded: true })
    expect(result.blob.type).toBe('image/webp')
    expect(tools.encode).toHaveBeenCalledWith({ width: 4000, height: 2000 }, 1600, 800, qualitySteps[0])
  })

  test('lowers the quality until the file fits', async () => {
    const tools = codec(2000, 1000, [maxAttachmentBytes + 1, maxAttachmentBytes + 1, 500])

    const result = await processImage(file('image/png', 2_000_000), tools)

    expect(tools.encode).toHaveBeenCalledTimes(3)
    expect(tools.encode.mock.calls.map((call) => call[3])).toEqual(qualitySteps.slice(0, 3))
    expect(result.blob.size).toBe(500)
  })

  test('shrinks the image when no quality is enough', async () => {
    const tools = codec(1600, 1600, [...qualitySteps.map(() => maxAttachmentBytes + 1), 500])

    const result = await processImage(file('image/png', 5_000_000), tools)

    expect(result).toMatchObject({ width: 1200, height: 1200 })
  })

  test('gives up when even a tiny image stays too large', async () => {
    const tools = codec(1600, 1600, [maxAttachmentBytes + 1])

    await expect(processImage(file('image/png', 5_000_000), tools)).rejects.toMatchObject({
      reason: 'too_large',
    })
  })

  test('re-encodes an image of an accepted type that is over the byte limit', async () => {
    const result = await processImage(file('image/webp', maxAttachmentBytes + 1), codec(1000, 1000))

    expect(result.reencoded).toBe(true)
  })

  test('re-encodes an image of a type the server does not accept', async () => {
    const result = await processImage(file('image/bmp', 1000), codec(100, 100))

    expect(result.reencoded).toBe(true)
  })
})

describe('names', () => {
  test('changes the extension to match the stored type', () => {
    expect(attachmentFilename('Holiday photo.HEIC', 'image/webp')).toBe('Holiday photo.webp')
    expect(attachmentFilename('a.b.png', 'image/png')).toBe('a.b.png')
    expect(attachmentFilename('', 'image/webp')).toBe('image.webp')
  })

  test('keeps a long name within the server limit when the extension grows', () => {
    const name = `${'a'.repeat(maxAttachmentFilenameLength - 4)}.png`

    const result = attachmentFilename(name, 'image/webp')

    expect(result).toHaveLength(maxAttachmentFilenameLength)
    expect(result.endsWith('.webp')).toBe(true)
  })

  test('drops a whole emoji rather than half of it when shortening a long name', () => {
    const kept = 'a'.repeat(maxAttachmentFilenameLength - 6)
    const name = `${kept}😀😀.png`

    const result = attachmentFilename(name, 'image/webp')

    expect(result).toBe(`${kept}.webp`)
    expect(result.length).toBeLessThanOrEqual(maxAttachmentFilenameLength)
  })

  test('proposes the file name as alt text, without brackets', () => {
    expect(altFromFilename('my [photo] (1).png')).toBe('my photo 1')
    expect(altFromFilename('')).toBe('')
  })
})

test('frees the decoded image after processing, even when it is rejected', async () => {
  const close = vi.fn()
  const tools: ImageCodec = {
    decode: async () => ({ width: 5000, height: 5000, close }),
    encode: async () => file('image/webp', maxAttachmentBytes + 1),
  }

  await expect(processImage(file('image/png', 9_000_000), tools)).rejects.toBeInstanceOf(ImageRejectedError)

  expect(close).toHaveBeenCalledTimes(1)
})

test('keeps a larger image under the limit of a paid plan', async () => {
  const large = file('image/webp', maxAttachmentBytes + 1)
  const tools = codec(100, 100, [maxAttachmentBytes + 1])

  const result = await processImage(large, tools, 10 * maxAttachmentBytes)

  expect(result.blob.size).toBe(maxAttachmentBytes + 1)
  expect(tools.encode).toHaveBeenCalledTimes(1)
})
