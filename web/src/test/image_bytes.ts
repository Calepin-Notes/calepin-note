/** Image files built byte by byte: real enough for a browser to decode them, small whatever their size. */

const ascii = (text: string) => [...text].map((character) => character.charCodeAt(0))
const uint16 = (value: number) => [value >> 8, value & 0xff]
const uint16le = (value: number) => [value & 0xff, value >> 8]
const uint32 = (value: number) => [...uint16(value >>> 16), ...uint16(value & 0xffff)]

/** The first bytes of a PNG: its header and nothing after, so no decoder can read the image. */
export function pngHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  const header = [...ascii('IHDR'), ...uint32(width), ...uint32(height), 8, 2, 0, 0, 0]
  return new Uint8Array([...signature, ...uint32(13), ...header, 0, 0, 0, 0])
}

/** Data sub-blocks of at most 255 bytes, then the closing empty one. */
function subBlocks(bytes: readonly number[]): number[] {
  const count = Math.ceil(bytes.length / 255)
  const blocks = Array.from({ length: count }, (_unused, index) =>
    bytes.slice(index * 255, (index + 1) * 255)
  )
  return [...blocks.flatMap((block) => [block.length, ...block]), 0]
}

/** Pixels of the first color, as one-byte LZW codes: a clear code often enough never to widen them. */
function flatPixels(count: number): number[] {
  const clear = 128
  const end = 129
  const run = 100
  const runs = Array.from({ length: Math.ceil(count / run) }, (_unused, index) => [
    clear,
    ...Array.from({ length: Math.min(run, count - index * run) }, () => 0),
  ])
  return [...runs.flat(), end]
}

function gifFrame(width: number, height: number): number[] {
  const delay = [0x21, 0xf9, 4, 0, 10, 0, 0, 0]
  const descriptor = [0x2c, 0, 0, 0, 0, ...uint16le(width), ...uint16le(height), 0]
  return [...delay, ...descriptor, 7, ...subBlocks(flatPixels(width * height))]
}

/** A one-color GIF of `frames` frames, looping like an animation whatever their number. */
export function gifBytes(width: number, height: number, frames = 1): Uint8Array<ArrayBuffer> {
  const colors = Array.from({ length: 128 * 3 }, () => 0x80)
  const loop = [0x21, 0xff, 11, ...ascii('NETSCAPE2.0'), 3, 1, 0, 0, 0]
  const screen = [...ascii('GIF89a'), ...uint16le(width), ...uint16le(height), 0xf6, 0, 0]
  const images = Array.from({ length: frames }, () => gifFrame(width, height)).flat()
  return new Uint8Array([...screen, ...colors, ...loop, ...images, 0x3b])
}
