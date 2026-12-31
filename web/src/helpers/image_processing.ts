import {
  isAttachmentMimeType,
  maxAttachmentBytes,
  maxAttachmentDimension,
  maxAttachmentFilenameLength,
} from '@calepin/shared'
import { isAnimatedGif, isGifHead, readImageSize, type ImageSize } from './image_header'

/**
 * Client-side preparation of an image before it becomes an attachment
 * (SPEC §8): at most `maxAttachmentDimension` px on the longest side, at
 * most the size the plan allows, encoded as WebP, with no metadata (EXIF / GPS).
 * Pure logic over a codec, so
 * it is tested without a canvas; the browser codec lives in
 * `attachments/browser_codec.ts`.
 */
export interface DecodedImage {
  width: number
  height: number
  /** Frees the decoded pixels once the image has been processed. */
  close?: () => void
}

export interface ImageCodec {
  /** Decodes an image; rejects when the bytes are not a readable image. */
  decode(file: Blob): Promise<DecodedImage>
  /** Draws the image at the given size and encodes it as `image/webp`. */
  encode(image: DecodedImage, width: number, height: number, quality: number): Promise<Blob>
}

export interface ProcessedImage {
  blob: Blob
  width: number
  height: number
  /** False only for a GIF within the limits, kept as is: it may be animated. */
  reencoded: boolean
}

export type ImageRejection = 'not_image' | 'unsupported' | 'unreadable' | 'too_large' | 'animated_too_large'

export class ImageRejectedError extends Error {
  constructor(readonly reason: ImageRejection) {
    super(`Image rejected: ${reason}`)
  }
}

/** WebP qualities tried in turn at one size. */
export const qualitySteps = [0.85, 0.72, 0.6, 0.45, 0.3] as const
/** Each extra round shrinks the image by this factor. */
const shrinkFactor = 0.75
const maxShrinkRounds = 4
/** Images above this many pixels are refused (memory of the decode and the canvas). */
export const maxImagePixels = 50_000_000

/**
 * True when the bytes themselves are a GIF (`GIF87a` / `GIF89a`), whatever
 * type the file declares: the declared type is not trusted.
 */
export async function isGifBytes(file: Blob): Promise<boolean> {
  try {
    return isGifHead(new Uint8Array(await file.slice(0, 6).arrayBuffer()))
  } catch {
    return false
  }
}

/** Size scaled down to fit `max` on its longest side (never enlarged), rounded to whole pixels. */
export function fitWithin(
  width: number,
  height: number,
  max = maxAttachmentDimension
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

function assertImage(file: Blob): void {
  if (!file.type.startsWith('image/')) throw new ImageRejectedError('not_image')
  // SVG can carry script; the server refuses it too.
  if (file.type === 'image/svg+xml') throw new ImageRejectedError('unsupported')
}

async function decode(file: Blob, codec: ImageCodec): Promise<DecodedImage> {
  try {
    const image = await codec.decode(file)
    if (!(image.width > 0 && image.height > 0)) throw new Error('empty image')
    return image
  } catch {
    throw new ImageRejectedError('unreadable')
  }
}

function assertWithinPixelCap(image: ImageSize): void {
  if (image.width * image.height > maxImagePixels) throw new ImageRejectedError('too_large')
}

/** The encoder must hand back a type the server accepts: the attachment's type is the blob's. */
function assertAcceptedEncoding(blob: Blob): void {
  if (!isAttachmentMimeType(blob.type)) throw new ImageRejectedError('unsupported')
}

/**
 * Resizes and encodes an image. Everything is re-encoded, so that no EXIF /
 * GPS metadata survives (JPEG, but also PNG `eXIf` chunks and WebP), except a
 * GIF within the limits, which stays byte for byte to remain animated; it is
 * recognised by its bytes, not by its declared type. An animated GIF that
 * would need resizing is refused: re-encoding would flatten it. A still one
 * is re-encoded like any image.
 *
 * The size the file declares is checked first, so that a huge image is
 * never decoded; the decoded size is checked too, for the formats whose
 * header is not read and for a file that lies.
 */
export async function processImage(
  file: Blob,
  codec: ImageCodec,
  maxBytes = maxAttachmentBytes
): Promise<ProcessedImage> {
  assertImage(file)
  const declared = await readImageSize(file)
  if (declared) assertWithinPixelCap(declared)
  const gif = await isGifBytes(file)
  const image = await decode(file, codec)
  try {
    assertWithinPixelCap(image)
    return await fitAndEncode(file, image, codec, { gif, maxBytes })
  } finally {
    image.close?.()
  }
}

async function fitAndEncode(
  file: Blob,
  image: DecodedImage,
  codec: ImageCodec,
  { gif, maxBytes }: { gif: boolean; maxBytes: number }
): Promise<ProcessedImage> {
  const fitted = fitWithin(image.width, image.height)
  const unchanged = fitted.width === image.width && fitted.height === image.height
  if (gif && unchanged && file.size <= maxBytes) {
    // The stored type is the blob's: it must say GIF, whatever the file declared.
    const blob = file.type === 'image/gif' ? file : file.slice(0, file.size, 'image/gif')
    return { blob, width: image.width, height: image.height, reencoded: false }
  }
  if (gif && isAnimatedGif(new Uint8Array(await file.arrayBuffer())))
    throw new ImageRejectedError('animated_too_large')
  let { width, height } = fitted
  for (let round = 0; round <= maxShrinkRounds; round += 1) {
    for (const quality of qualitySteps) {
      const blob = await codec.encode(image, width, height, quality)
      assertAcceptedEncoding(blob)
      if (blob.size <= maxBytes) return { blob, width, height, reencoded: true }
    }
    width = Math.max(1, Math.round(width * shrinkFactor))
    height = Math.max(1, Math.round(height * shrinkFactor))
  }
  throw new ImageRejectedError('too_large')
}

const extensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

/**
 * File name matching the stored bytes: the extension follows the (re-encoded) type.
 * The base name is cut so a longer extension (`.png` → `.webp`) never pushes the
 * name past the server's limit, which would refuse the upload.
 */
export function attachmentFilename(original: string, mime: string): string {
  const extension = extensions[mime] ?? 'webp'
  const room = maxAttachmentFilenameLength - extension.length - 1
  // The server counts UTF-16 units: cut there, then drop the half of an emoji left at the end.
  const base =
    original
      .replace(/\.[^./\\]*$/, '')
      .trim()
      .slice(0, room)
      .replace(/[\uD800-\uDBFF]$/, '')
      .trim() || 'image'
  return `${base}.${extension}`
}

/** Alt text proposed for a new image: its file name without the extension. */
export function altFromFilename(filename: string): string {
  return filename
    .replace(/\.[^./\\]*$/, '')
    .replace(/[\][()\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
