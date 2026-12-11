/**
 * Where the assistant's prompt panel goes, relative to the editor's box:
 * under the end of the selected passage, or above its start when there is
 * no room left under it. Kept inside the box sideways.
 */
export interface Box {
  top: number
  left: number
  width: number
  height: number
}

export interface PromptAnchor {
  /** Editor's box and the passage's ends, in viewport coordinates. */
  box: Box
  start: { top: number; left: number }
  end: { bottom: number; left: number }
  /** Size the panel may take. */
  panel: { width: number; height: number }
}

export interface PromptPlacement {
  left: number
  /** Distance from the top of the box (panel under the passage)… */
  top?: number
  /** …or from its bottom (panel above the passage). */
  bottom?: number
}

const gap = 4

export function promptPlacement({ box, start, end, panel }: PromptAnchor): PromptPlacement {
  const left = Math.max(Math.min(start.left - box.left, box.width - panel.width), 0)
  const top = end.bottom - box.top + gap
  const fitsUnder = top + panel.height <= box.height
  const roomAbove = start.top - box.top - gap
  if (fitsUnder || roomAbove < panel.height) return { left, top: Math.max(top, 0) }
  return { left, bottom: box.height - roomAbove }
}
