import { isAttachmentMimeType, maxAttachmentBytes, maxAttachmentDimension } from '@calepin/shared'

/**
 * Client-side preparation of an image before it becomes an attachment
 * (SPEC §8): at most `maxAttachmentDimension` px on the longest side, at
 * most `maxAttachmentBytes`, encoded as WebP. Pure logic over a codec, so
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
  /** False when the original file was small enough to be kept as is. */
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
/** Decoded images above this many pixels are refused (memory of the decode and the canvas). */
export const maxImagePixels = 50_000_000
/** Types kept byte for byte when small enough; JPEG is always re-encoded to drop its EXIF / GPS data. */
const passThroughTypes = new Set(['image/png', 'image/webp', 'image/gif'])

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

function assertWithinPixelCap(image: DecodedImage): void {
  if (image.width * image.height > maxImagePixels) throw new ImageRejectedError('too_large')
}

/** The encoder must hand back a type the server accepts: the attachment's type is the blob's. */
function assertAcceptedEncoding(blob: Blob): void {
  if (!isAttachmentMimeType(blob.type)) throw new ImageRejectedError('unsupported')
}

/**
 * Resizes and encodes an image. A file already within the limits, in an
 * accepted format (a small GIF stays animated) is kept untouched, except
 * JPEG, always re-encoded so that its EXIF / GPS metadata is dropped. A GIF
 * that would need resizing is refused: re-encoding would flatten it.
 */
export async function processImage(file: Blob, codec: ImageCodec): Promise<ProcessedImage> {
  assertImage(file)
  const image = await decode(file, codec)
  try {
    assertWithinPixelCap(image)
    return await fitAndEncode(file, image, codec)
  } finally {
    image.close?.()
  }
}

async function fitAndEncode(file: Blob, image: DecodedImage, codec: ImageCodec): Promise<ProcessedImage> {
  const fitted = fitWithin(image.width, image.height)
  const unchanged = fitted.width === image.width && fitted.height === image.height
  if (unchanged && passThroughTypes.has(file.type) && file.size <= maxAttachmentBytes) {
    return { blob: file, width: image.width, height: image.height, reencoded: false }
  }
  if (file.type === 'image/gif') throw new ImageRejectedError('animated_too_large')
  let { width, height } = fitted
  for (let round = 0; round <= maxShrinkRounds; round += 1) {
    for (const quality of qualitySteps) {
      const blob = await codec.encode(image, width, height, quality)
      assertAcceptedEncoding(blob)
      if (blob.size <= maxAttachmentBytes) return { blob, width, height, reencoded: true }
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

/** File name matching the stored bytes: the extension follows the (re-encoded) type. */
export function attachmentFilename(original: string, mime: string): string {
  const base = original.replace(/\.[^./\\]*$/, '').trim() || 'image'
  return `${base}.${extensions[mime] ?? 'webp'}`
}

/** Alt text proposed for a new image: its file name without the extension. */
export function altFromFilename(filename: string): string {
  return filename
    .replace(/\.[^./\\]*$/, '')
    .replace(/[\][()\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
