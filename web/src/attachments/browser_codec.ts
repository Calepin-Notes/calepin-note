import type { DecodedImage, ImageCodec } from '@/helpers/image_processing'

interface BitmapImage extends DecodedImage {
  bitmap: ImageBitmap
}

function isBitmapImage(image: DecodedImage): image is BitmapImage {
  return 'bitmap' in image
}

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** WebP first; a browser that cannot encode it hands back another type (often PNG): JPEG then. */
const encodings = ['image/webp', 'image/jpeg'] as const

async function offscreenBlob(
  width: number,
  height: number,
  draw: (context: Context) => void,
  type: string,
  quality: number
): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No 2D context')
  draw(context)
  return canvas.convertToBlob({ type, quality })
}

function domCanvasBlob(
  width: number,
  height: number,
  draw: (context: Context) => void,
  type: string,
  quality: number
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return Promise.reject(new Error('No 2D context'))
  draw(context)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), type, quality)
  )
}

async function toBlob(
  width: number,
  height: number,
  draw: (context: Context) => void,
  quality: number
): Promise<Blob> {
  const render = typeof OffscreenCanvas !== 'undefined' ? offscreenBlob : domCanvasBlob
  for (const type of encodings) {
    const blob = await render(width, height, draw, type, quality)
    if (blob.type === type) return blob
  }
  throw new Error('No supported encoding')
}

/**
 * Browser implementation of the image codec: `createImageBitmap` to decode,
 * a canvas (OffscreenCanvas when available) to resize and encode as WebP.
 */
export const browserImageCodec: ImageCodec = {
  async decode(file) {
    const bitmap = await createImageBitmap(file)
    return {
      width: bitmap.width,
      height: bitmap.height,
      bitmap,
      close: () => bitmap.close(),
    } satisfies BitmapImage
  },
  async encode(image, width, height, quality) {
    if (!isBitmapImage(image)) throw new Error('Not a decoded bitmap')
    return toBlob(width, height, (context) => context.drawImage(image.bitmap, 0, 0, width, height), quality)
  },
}
