/**
 * Placement of a popover anchored on a control (the tour, SPEC §8.9):
 * plain geometry on viewport coordinates, no positioning library.
 */
export interface Rect {
  top: number
  left: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

export const popoverPlacements = ['bottom', 'top', 'right', 'left'] as const
export type PopoverPlacement = (typeof popoverPlacements)[number] | 'center'

export interface PopoverPosition {
  top: number
  left: number
  placement: PopoverPlacement
}

export interface PopoverPositionOptions {
  /** Space between the anchor and the popover (px). */
  gap?: number
  /** Space kept free along the viewport edges (px). */
  margin?: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/** Top-left corner of the popover on each side of the anchor, before clamping. */
function candidates(
  anchor: Rect,
  popover: Size,
  gap: number
): Record<(typeof popoverPlacements)[number], Rect> {
  const centeredLeft = anchor.left + anchor.width / 2 - popover.width / 2
  const centeredTop = anchor.top + anchor.height / 2 - popover.height / 2
  return {
    bottom: { ...popover, top: anchor.top + anchor.height + gap, left: centeredLeft },
    top: { ...popover, top: anchor.top - gap - popover.height, left: centeredLeft },
    right: { ...popover, top: centeredTop, left: anchor.left + anchor.width + gap },
    left: { ...popover, top: centeredTop, left: anchor.left - gap - popover.width },
  }
}

/** Whether the popover fits beside the anchor on the axis of that side. */
function fits(side: (typeof popoverPlacements)[number], box: Rect, viewport: Size, margin: number): boolean {
  if (side === 'bottom') return box.top + box.height <= viewport.height - margin
  if (side === 'top') return box.top >= margin
  if (side === 'right') return box.left + box.width <= viewport.width - margin
  return box.left >= margin
}

/** Whether a rectangle is at least partly inside the viewport. */
export function isInViewport(rect: Rect, viewport: Size): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.top < viewport.height &&
    rect.left < viewport.width &&
    rect.top + rect.height > 0 &&
    rect.left + rect.width > 0
  )
}

/**
 * Where a popover of a given size goes: under its anchor when there is
 * room, otherwise above, to the right, then to the left, always kept
 * inside the viewport. Without an anchor (control missing or out of the
 * screen), or when no side has room, it is centered.
 */
export function placePopover(
  anchor: Rect | null,
  popover: Size,
  viewport: Size,
  { gap = 10, margin = 8 }: PopoverPositionOptions = {}
): PopoverPosition {
  const maxTop = viewport.height - margin - popover.height
  const maxLeft = viewport.width - margin - popover.width
  const centered: PopoverPosition = {
    top: clamp((viewport.height - popover.height) / 2, margin, maxTop),
    left: clamp((viewport.width - popover.width) / 2, margin, maxLeft),
    placement: 'center',
  }
  if (!anchor || !isInViewport(anchor, viewport)) return centered
  const boxes = candidates(anchor, popover, gap)
  const side = popoverPlacements.find((placement) => fits(placement, boxes[placement], viewport, margin))
  if (!side) return centered
  return {
    top: clamp(boxes[side].top, margin, maxTop),
    left: clamp(boxes[side].left, margin, maxLeft),
    placement: side,
  }
}

/** The anchor's rectangle grown by `padding` on every side (the highlight). */
export function highlightRect(anchor: Rect, padding = 4): Rect {
  return {
    top: anchor.top - padding,
    left: anchor.left - padding,
    width: anchor.width + padding * 2,
    height: anchor.height + padding * 2,
  }
}

export interface PanelPosition {
  top: number
  left: number
  /** Least width of the panel: the one of its field. */
  width: number
}

/**
 * Where the panel of a field goes: under it and as wide, aligned on its
 * start; above when only that side has room, or the most of it. Kept inside
 * the viewport.
 */
export function placePanel(
  anchor: Rect,
  panel: Size,
  viewport: Size,
  { gap = 4, margin = 8 }: PopoverPositionOptions = {}
): PanelPosition {
  const below = anchor.top + anchor.height + gap
  const above = anchor.top - gap - panel.height
  const roomBelow = viewport.height - margin - below
  const roomAbove = anchor.top - gap - margin
  const goesBelow = panel.height <= roomBelow || roomBelow >= roomAbove
  const width = Math.max(panel.width, anchor.width)
  return {
    top: clamp(goesBelow ? below : above, margin, viewport.height - margin - panel.height),
    left: clamp(anchor.left, margin, viewport.width - margin - width),
    width: anchor.width,
  }
}
