import { describe, expect, test } from 'vitest'
import { gifBytes, pngHeader } from '@/test/image_bytes'
import { isAnimatedGif, readImageSize } from './image_header'

const ascii = (text: string) => [...text].map((character) => character.charCodeAt(0))
const uint32 = (value: number) => [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
const zeros = (count: number) => Array.from({ length: count }, () => 0)

const sizeOf = (bytes: readonly number[] | Uint8Array<ArrayBuffer>) =>
  readImageSize(new Blob([new Uint8Array(bytes)]))

function webp(chunk: string, payload: readonly number[]): number[] {
  return [...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii(chunk), 0, 0, 0, 0, ...payload]
}

/** An ISO box: size, type, content. */
const box = (type: string, content: readonly number[]) => [
  ...uint32(content.length + 8),
  ...ascii(type),
  ...content,
]
const ispe = (width: number, height: number) =>
  box('ispe', [...zeros(4), ...uint32(width), ...uint32(height)])

describe('readImageSize', () => {
  test('reads a PNG', async () => {
    expect(await sizeOf(pngHeader(10_000, 6000))).toEqual({ width: 10_000, height: 6000 })
  })

  test('reads a GIF', async () => {
    expect(await sizeOf(gifBytes(300, 20))).toEqual({ width: 300, height: 20 })
  })

  test('reads a JPEG past its metadata, its tables and fill bytes', async () => {
    const metadata = [0xff, 0xe1, 0xff, 0xff, ...zeros(0xffff - 2)]
    const tables = [0xff, 0xc4, 0, 4, 1, 2]
    const frame = [0xff, 0xff, 0xc2, 0, 17, 8, 0x17, 0x70, 0x27, 0x10, 3, 0, 0, 0]

    expect(await sizeOf([0xff, 0xd8, ...metadata, ...tables, ...frame])).toEqual({
      width: 10_000,
      height: 6000,
    })
  })

  test('reads the three kinds of WebP', async () => {
    const extended = webp('VP8X', [0, 0, 0, 0, 0x0f, 0x27, 0, 0x6f, 0x17, 0, 0, 0])
    const lossless = webp('VP8L', [0x2f, 0x1f, 0xc3, 0x95, 0, ...zeros(8)])
    const lossy = webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 0x20, 0x03, 0x58, 0x02, 0, 0])

    expect(await sizeOf(extended)).toEqual({ width: 10_000, height: 6000 })
    expect(await sizeOf(lossless)).toEqual({ width: 800, height: 600 })
    expect(await sizeOf(lossy)).toEqual({ width: 800, height: 600 })
  })

  test('reads a BMP, rows from top to bottom included', async () => {
    const head = [...ascii('BM'), ...zeros(12), 40, 0, 0, 0]

    expect(await sizeOf([...head, 0x20, 3, 0, 0, 0xa8, 0xfd, 0xff, 0xff])).toEqual({
      width: 800,
      height: 600,
    })
  })

  test('reads the largest size of a HEIC or AVIF, not the one of a tile or a thumbnail', async () => {
    const properties = box('ipco', [...ispe(512, 512), ...ispe(10_000, 6000), ...ispe(320, 240)])
    const meta = box('meta', [...zeros(4), ...box('hdlr', zeros(20)), ...box('iprp', properties)])
    const file = [...box('ftyp', ascii('heic0000')), ...meta]

    expect(await sizeOf(file)).toEqual({ width: 10_000, height: 6000 })
  })

  test('says nothing of an unknown, cut or empty file', async () => {
    expect(await sizeOf(ascii('not an image at all, only some text'))).toBeNull()
    expect(await sizeOf(pngHeader(10, 10).slice(0, 20))).toBeNull()
    expect(await sizeOf([0xff, 0xd8, 0xff, 0xe1, 0, 4])).toBeNull()
    expect(await sizeOf(box('ftyp', ascii('heic0000')))).toBeNull()
    expect(await sizeOf([])).toBeNull()
    expect(await sizeOf(pngHeader(0, 10))).toBeNull()
  })

  test('says nothing of a file that cannot be read', async () => {
    const lost = { size: 10, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('gone')) }) }

    expect(await readImageSize(lost as unknown as Blob)).toBeNull()
  })
})

describe('isAnimatedGif', () => {
  test('tells several frames from one, even in a file that loops', () => {
    expect(isAnimatedGif(gifBytes(20, 20, 2))).toBe(true)
    expect(isAnimatedGif(gifBytes(20, 20, 1))).toBe(false)
  })

  test('skips the colors of a frame', () => {
    const screen = [...ascii('GIF87a'), 1, 0, 1, 0, 0, 0, 0]
    // Two local colors holding the byte that opens a frame.
    const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x80, 0x2c, 0x2c, 0x2c, 0x2c, 0x2c, 0x2c, 2, 2, 0x4c, 1, 0]

    expect(isAnimatedGif(new Uint8Array([...screen, ...frame, 0x3b]))).toBe(false)
    expect(isAnimatedGif(new Uint8Array([...screen, ...frame, ...frame, 0x3b]))).toBe(true)
  })

  test('stops at the end of a cut file, and at bytes that are no block', () => {
    const still = gifBytes(20, 20)

    expect(isAnimatedGif(still.slice(0, -40))).toBe(false)
    expect(isAnimatedGif(new Uint8Array([...still.slice(0, -1), 7, 0x2c, 0x2c]))).toBe(false)
    expect(isAnimatedGif(new Uint8Array())).toBe(false)
  })
})
