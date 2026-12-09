/**
 * Geometry of the window as `window.visualViewport` reports it: the visible
 * area, which the on-screen keyboard shrinks, inside the layout viewport.
 */
export interface ViewportBox {
  /** `window.innerHeight`: height of the layout viewport. */
  layoutHeight: number
  /** `visualViewport.height`. */
  height: number
  /** `visualViewport.offsetTop`. */
  offsetTop: number
  /** `visualViewport.scale`: above 1 while the page is pinch-zoomed. */
  scale: number
}

/** Pinch-zoom factors this close to 1 are rounding, not a zoom. */
const unzoomedTolerance = 0.01

export function isZoomed(scale: number): boolean {
  return Math.abs(scale - 1) > unzoomedTolerance
}

/**
 * Height hidden at the bottom of the layout viewport by the on-screen
 * keyboard. 0 when the keyboard resizes the page itself, or without a
 * visual viewport (`null`): the bottom of the page is then above it.
 *
 * Also 0 while the page is pinch-zoomed: the visual viewport then shrinks
 * by the zoom too, so its size no longer tells a keyboard apart, and a
 * fixed bar cannot follow a zoomed viewport anyway. Measuring resumes once
 * the zoom is back to 1; the bar meanwhile sits at the bottom of the page.
 */
export function keyboardInset(box: ViewportBox | null): number {
  if (!box || isZoomed(box.scale)) return 0
  return Math.max(0, Math.round(box.layoutHeight - box.height - box.offsetTop))
}

/** Below this, the hidden strip is browser chrome (an address bar sliding away), not a keyboard. */
export const keyboardMinHeight = 120

export function isKeyboardOpen(inset: number): boolean {
  return inset >= keyboardMinHeight
}

export interface TouchEditingContext {
  phone: boolean
  coarsePointer: boolean
  keyboardInset: number
}

/**
 * Whether the editor uses the edit bar above the keyboard (SPEC §8.1)
 * rather than its floating toolbars: always on a phone-sized screen; on a
 * larger touch screen, only while an on-screen keyboard is seen (a tablet
 * with a hardware keyboard keeps the desktop toolbars).
 */
export function usesEditBar(context: TouchEditingContext): boolean {
  return context.phone || (context.coarsePointer && isKeyboardOpen(context.keyboardInset))
}
