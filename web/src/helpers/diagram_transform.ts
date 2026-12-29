/**
 * Zoom and pan of a diagram in the preview (SPEC §8.3).
 */
export interface DiagramTransform {
  scale: number
  x: number
  y: number
}

export const identityTransform: DiagramTransform = { scale: 1, x: 0, y: 0 }

const minScale = 0.25
const maxScale = 8

export function zoomBy(transform: DiagramTransform, factor: number): DiagramTransform {
  const scale = Math.min(maxScale, Math.max(minScale, transform.scale * factor))
  return { ...transform, scale: Math.round(scale * 1000) / 1000 }
}

export function panBy(transform: DiagramTransform, dx: number, dy: number): DiagramTransform {
  return { ...transform, x: transform.x + dx, y: transform.y + dy }
}

export function transformCss(transform: DiagramTransform): string {
  return `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`
}

/** Reads a transform stored on an element (`data-transform`), or the identity. */
export function parseTransform(raw: string | undefined): DiagramTransform {
  const [scale, x, y] = (raw ?? '').split(',').map(Number)
  const valid = [scale, x, y].every((value) => value !== undefined && Number.isFinite(value))
  return valid ? { scale: scale as number, x: x as number, y: y as number } : identityTransform
}

export function serializeTransform(transform: DiagramTransform): string {
  return `${transform.scale},${transform.x},${transform.y}`
}

/** A key pressed on a diagram, with its modifiers. */
export interface DiagramKey {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
}

/** Pixels an arrow key moves a diagram by. */
const keyStep = 40
export const zoomInFactor = 1.25
export const zoomOutFactor = 0.8

const keyChanges: Record<string, (transform: DiagramTransform) => DiagramTransform> = {
  // The arrows move the view, as on a map: Right shows what is on the right.
  ArrowLeft: (transform) => panBy(transform, keyStep, 0),
  ArrowRight: (transform) => panBy(transform, -keyStep, 0),
  ArrowUp: (transform) => panBy(transform, 0, keyStep),
  ArrowDown: (transform) => panBy(transform, 0, -keyStep),
  '+': (transform) => zoomBy(transform, zoomInFactor),
  // The key of `+` on many keyboards, pressed without Shift.
  '=': (transform) => zoomBy(transform, zoomInFactor),
  '-': (transform) => zoomBy(transform, zoomOutFactor),
  '0': () => identityTransform,
}

/**
 * What a key does to a diagram: arrows move it, `+` and `-` zoom, `0` puts
 * it back. `null` for any other key, or one held with Ctrl, Cmd or Alt (the
 * browser's own zoom).
 */
export function diagramKeyChange(
  event: DiagramKey
): ((transform: DiagramTransform) => DiagramTransform) | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null
  return keyChanges[event.key] ?? null
}
