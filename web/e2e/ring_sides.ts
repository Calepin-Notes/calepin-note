import type { Locator, Page } from '@playwright/test'

/** Room around the control in the picture: more than the ring (1px away, 2px wide). */
const margin = 6
/** Share of a side that must be in the ring's color: its rounded corners are not on the line. */
const drawnShare = 0.5

/**
 * The sides of `control` whose focus ring is not seen on screen: cut by a
 * scrolling ancestor, or covered by a neighbour. Reads the pixels, since
 * neither shows in the computed styles. A ring drawn inside counts too.
 */
export async function clippedRingSides(page: Page, control: Locator): Promise<string[]> {
  // A key first: the browser shows the ring to keyboard users only.
  await page.keyboard.press('Shift')
  await control.focus()
  // A field may leave its ring to the frame around it (the search of the notes).
  const drawn = (await control.evaluateHandle(ringOwner)).asElement()
  const box = await drawn?.boundingBox()
  if (!drawn || !box) throw new Error('no focus ring is drawn')
  const clip = {
    x: Math.max(0, Math.floor(box.x) - margin),
    y: Math.max(0, Math.floor(box.y) - margin),
    width: Math.ceil(box.width) + 2 * margin,
    height: Math.ceil(box.height) + 2 * margin,
  }
  const picture = await page.screenshot({ clip, animations: 'disabled', scale: 'css' })
  return drawn.evaluate(readSides, {
    picture: picture.toString('base64'),
    left: box.x - clip.x,
    top: box.y - clip.y,
    width: box.width,
    height: box.height,
    drawnShare,
  })
}

/** In the page: the element that draws the ring of a focused control, itself or an ancestor. */
function ringOwner(control: Element): Element | null {
  let owner: Element | null = control
  while (owner && getComputedStyle(owner).outlineStyle !== 'solid') owner = owner.parentElement
  return owner
}

interface Picture {
  picture: string
  left: number
  top: number
  width: number
  height: number
  drawnShare: number
}

/** In the page: for each side, whether one line of pixels near the edge is mostly of the ring's color. */
async function readSides(element: Element, options: Picture): Promise<string[]> {
  const bytes = Uint8Array.from(atob(options.picture), (char) => char.charCodeAt(0))
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('no 2d canvas')
  context.fillStyle = getComputedStyle(element).outlineColor
  context.fillRect(0, 0, 1, 1)
  const ring = context.getImageData(0, 0, 1, 1).data
  context.drawImage(bitmap, 0, 0)
  const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height)

  const isRing = (x: number, y: number) => {
    const at = (Math.round(y) * bitmap.width + Math.round(x)) * 4
    return [0, 1, 2].every(
      (channel) => Math.abs((pixels.data[at + channel] ?? 0) - (ring[channel] ?? 0)) < 24
    )
  }
  const right = options.left + options.width
  const bottom = options.top + options.height
  // From 4px outside the edge to 3px inside it: wherever the ring is drawn.
  const reach = [-4, -3, -2, -1, 0, 1, 2]
  const drawn = (length: number, pixel: (along: number, depth: number) => boolean) =>
    reach.some((depth) => {
      const line = Array.from({ length: Math.floor(length) }, (_, along) => pixel(along, depth))
      return line.filter(Boolean).length >= line.length * options.drawnShare
    })
  const sides = {
    top: drawn(options.width, (along, depth) => isRing(options.left + along, options.top + depth)),
    right: drawn(options.height, (along, depth) => isRing(right - 1 - depth, options.top + along)),
    bottom: drawn(options.width, (along, depth) => isRing(options.left + along, bottom - 1 - depth)),
    left: drawn(options.height, (along, depth) => isRing(options.left + depth, options.top + along)),
  }
  return Object.entries(sides).flatMap(([side, seen]) => (seen ? [] : [side]))
}
