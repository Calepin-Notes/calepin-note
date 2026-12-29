/** Horizontal geometry of a scrolling element. */
export interface ScrollBox {
  scrollLeft: number
  clientWidth: number
  scrollWidth: number
}

/** Vertical geometry of a scrolling element. */
export interface VerticalScrollBox {
  scrollTop: number
  clientHeight: number
  scrollHeight: number
}

export interface ScrollEdges {
  /** Something is hidden before the visible part. */
  start: boolean
  /** Something is hidden after it. */
  end: boolean
}

/** Sizes are rounded by browsers: one pixel left to scroll is none. */
const tolerance = 1

/** On which sides a sideways scroller hides content. */
export function scrollEdges({ scrollLeft, clientWidth, scrollWidth }: ScrollBox): ScrollEdges {
  return {
    start: scrollLeft > tolerance,
    end: scrollWidth - clientWidth - scrollLeft > tolerance,
  }
}

/** Whether a scroller hides content above (start) and below (end) what it shows. */
export function verticalScrollEdges({
  scrollTop,
  clientHeight,
  scrollHeight,
}: VerticalScrollBox): ScrollEdges {
  return scrollEdges({ scrollLeft: scrollTop, clientWidth: clientHeight, scrollWidth: scrollHeight })
}
