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
}

/**
 * Height hidden at the bottom of the layout viewport by the on-screen
 * keyboard. 0 when the keyboard resizes the page itself, or without a
 * visual viewport (`null`): the bottom of the page is then above it.
 */
export function keyboardInset(box: ViewportBox | null): number {
  if (!box) return 0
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
