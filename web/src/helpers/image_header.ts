/**
 * Dimensions of an image read from the head of its file (issue #88): an
 * image is refused for its size before a decoder allocates its pixels. Only
 * a few bytes are read, wherever they are in the file. A format this module
 * does not know, or bytes that make no sense, give `null`: the decoder then
 * has the last word.
 */
export interface ImageSize {
  width: number
  height: number
}

/** Bytes of a part of the file, shorter past its end. */
type ByteReader = (offset: number, length: number) => Promise<Uint8Array>

const headLength = 32

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

function text(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.subarray(from, to))
}

/** The size when both sides are real, else `null`. */
function sized(width: number, height: number): ImageSize | null {
  return width > 0 && height > 0 ? { width, height } : null
}

function pngSize(head: Uint8Array): ImageSize | null {
  if (head.length < 24 || text(head, 1, 4) !== 'PNG' || text(head, 12, 16) !== 'IHDR') return null
  return sized(view(head).getUint32(16), view(head).getUint32(20))
}

export function isGifHead(head: Uint8Array): boolean {
  const signature = text(head, 0, 6)
  return signature === 'GIF87a' || signature === 'GIF89a'
}

function gifSize(head: Uint8Array): ImageSize | null {
  if (head.length < 10 || !isGifHead(head)) return null
  return sized(view(head).getUint16(6, true), view(head).getUint16(8, true))
}

function bmpSize(head: Uint8Array): ImageSize | null {
  if (head.length < 26 || text(head, 0, 2) !== 'BM') return null
  const data = view(head)
  // The oldest header (12 bytes) has 16-bit sides; a negative height means rows from top to bottom.
  if (data.getUint32(14, true) === 12) return sized(data.getUint16(18, true), data.getUint16(20, true))
  return sized(data.getInt32(18, true), Math.abs(data.getInt32(22, true)))
}

function webpSize(head: Uint8Array): ImageSize | null {
  if (head.length < 30 || text(head, 0, 4) !== 'RIFF' || text(head, 8, 12) !== 'WEBP') return null
  const data = view(head)
  const chunk = text(head, 12, 16)
  if (chunk === 'VP8X') {
    const uint24 = (offset: number) => data.getUint16(offset, true) + (data.getUint8(offset + 2) << 16)
    return sized(uint24(24) + 1, uint24(27) + 1)
  }
  if (chunk === 'VP8L') {
    const bits = data.getUint32(21, true)
    return sized((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
  }
  if (chunk !== 'VP8 ') return null
  return sized(data.getUint16(26, true) & 0x3fff, data.getUint16(28, true) & 0x3fff)
}

/** Most segments walked before the size of a JPEG: real files have a few dozen at most. */
const maxJpegSegments = 1000

/** Frame headers (SOF0 to SOF15), without the tables that share their range (DHT, JPG, DAC). */
function isJpegFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
}

/** Walks the segments up to the frame header: photos carry metadata and a thumbnail before it. */
async function jpegSize(head: Uint8Array, read: ByteReader): Promise<ImageSize | null> {
  if (head[0] !== 0xff || head[1] !== 0xd8) return null
  let offset = 2
  for (let count = 0; count < maxJpegSegments; count += 1) {
    const segment = await read(offset, 9)
    const marker = segment[1]
    if (segment.length < 9 || segment[0] !== 0xff || marker === undefined) return null
    if (marker === 0xff) {
      // A fill byte before the marker.
      offset += 1
      continue
    }
    const data = view(segment)
    if (isJpegFrame(marker)) return sized(data.getUint16(7), data.getUint16(5))
    offset += 2 + data.getUint16(2)
  }
  return null
}

interface Box {
  type: string
  /** Offsets of the content in the file. */
  from: number
  to: number
}

/** Most boxes read at one level of an ISO file. */
const maxBoxes = 1000

/** Boxes of an ISO base media file between two offsets, up to the first that makes no sense. */
async function readBoxes(read: ByteReader, from: number, to: number): Promise<Box[]> {
  const boxes: Box[] = []
  let offset = from
  while (offset + 8 <= to && boxes.length < maxBoxes) {
    const head = await read(offset, 16)
    if (head.length < 8) break
    const short = view(head).getUint32(0)
    const isLong = short === 1 && head.length === 16
    const headerSize = isLong ? 16 : 8
    const size = isLong ? Number(view(head).getBigUint64(8)) : short === 0 ? to - offset : short
    if (size < headerSize) break
    boxes.push({ type: text(head, 4, 8), from: offset + headerSize, to: Math.min(offset + size, to) })
    offset += size
  }
  return boxes
}

/**
 * HEIC and AVIF: the largest size declared (`ispe`), since the tiles and the
 * thumbnail of the picture declare theirs too.
 */
async function isoSize(head: Uint8Array, read: ByteReader, fileSize: number): Promise<ImageSize | null> {
  if (text(head, 4, 8) !== 'ftyp') return null
  const inside = async (boxes: Promise<Box[]>, type: string, skip = 0): Promise<Box[]> => {
    const box = (await boxes).find((item) => item.type === type)
    return box ? readBoxes(read, box.from + skip, box.to) : []
  }
  // `meta` starts with a version and flags (4 bytes), like `ispe`.
  const meta = inside(readBoxes(read, 0, fileSize), 'meta', 4)
  const properties = await inside(inside(meta, 'iprp'), 'ipco')
  const sizes = await Promise.all(
    properties
      .filter((box) => box.type === 'ispe')
      .map(async (box) => {
        const bytes = await read(box.from + 4, 8)
        return bytes.length < 8 ? null : sized(view(bytes).getUint32(0), view(bytes).getUint32(4))
      })
  )
  return sizes
    .filter((size) => size !== null)
    .reduce<ImageSize | null>(
      (largest, size) =>
        largest && largest.width * largest.height >= size.width * size.height ? largest : size,
      null
    )
}

/** Size an image file declares, or `null` when it cannot be told without decoding it. */
export async function readImageSize(file: Blob): Promise<ImageSize | null> {
  const read: ByteReader = async (offset, length) =>
    new Uint8Array(await file.slice(offset, offset + length).arrayBuffer())
  try {
    const head = await read(0, headLength)
    return (
      pngSize(head) ??
      gifSize(head) ??
      webpSize(head) ??
      bmpSize(head) ??
      (await jpegSize(head, read)) ??
      (await isoSize(head, read, file.size))
    )
  } catch {
    return null
  }
}

/** Offset after the color table a GIF packed byte announces. */
function skipColorTable(offset: number, packed: number): number {
  return packed & 0x80 ? offset + 3 * 2 ** ((packed & 0x07) + 1) : offset
}

/** Offset after a chain of GIF data sub-blocks and its closing zero. */
function skipSubBlocks(bytes: Uint8Array, start: number): number {
  let offset = start
  while (offset < bytes.length && bytes[offset] !== 0) offset += (bytes[offset] ?? 0) + 1
  return offset + 1
}

const gifExtension = 0x21
const gifFrame = 0x2c

/**
 * Whether a GIF holds more than one frame. Reads its blocks, not its pixels;
 * stops at the second frame, or where the file stops making sense (a
 * browser shows the frames before that point).
 */
export function isAnimatedGif(bytes: Uint8Array): boolean {
  let frames = 0
  let offset = skipColorTable(13, bytes[10] ?? 0)
  while (offset < bytes.length) {
    const block = bytes[offset]
    if (block === gifExtension) {
      offset = skipSubBlocks(bytes, offset + 2)
    } else if (block === gifFrame) {
      frames += 1
      if (frames > 1) return true
      // Position and size, the frame's own colors, then the LZW code size before the data.
      offset = skipSubBlocks(bytes, skipColorTable(offset + 10, bytes[offset + 9] ?? 0) + 1)
    } else {
      return false
    }
  }
  return false
}
