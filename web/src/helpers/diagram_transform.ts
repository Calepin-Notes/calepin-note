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
