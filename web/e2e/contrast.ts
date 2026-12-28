import type { Locator, Page } from '@playwright/test'
import { contrastRatio } from '@calepin/shared'

/**
 * WCAG contrast of a color an element is really drawn with (its focus ring,
 * its placeholder…) against the surface behind it. Translucent colors are
 * flattened the way the browser paints them, on a one-pixel canvas.
 * `from: 'parent'` starts at the parent's background, for what is drawn
 * outside the element's own box.
 */
export async function drawnContrast(
  element: Locator,
  { property, pseudo, from = 'self' }: { property: string; pseudo?: string; from?: 'self' | 'parent' }
): Promise<number> {
  const [color, surface] = await element.evaluate(
    (node, options) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) throw new Error('no 2d canvas')
      const hex = () =>
        `#${[...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
          .map((channel) => channel.toString(16).padStart(2, '0'))
          .join('')}`
      const paint = (value: string) => {
        context.fillStyle = value
        context.fillRect(0, 0, 1, 1)
      }
      const backgrounds: string[] = []
      let ancestor: Element | null = options.from === 'parent' ? node.parentElement : node
      for (; ancestor; ancestor = ancestor.parentElement) {
        backgrounds.unshift(getComputedStyle(ancestor).backgroundColor)
      }
      backgrounds.forEach(paint)
      const behind = hex()
      paint(getComputedStyle(node, options.pseudo).getPropertyValue(options.property))
      return [hex(), behind] as const
    },
    { property, pseudo, from }
  )
  return contrastRatio(color, surface)
}

/** Waits for the color transitions under way: elements fade from one theme's colors to the next. */
export async function settledColors(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // Transitions only: an endless animation, such as the editor's cursor, never finishes.
    const transitions = document.getAnimations().filter((animation) => animation instanceof CSSTransition)
    // `allSettled`: a transition replaced by a newer one rejects.
    await Promise.allSettled(transitions.map((transition) => transition.finished))
  })
}
