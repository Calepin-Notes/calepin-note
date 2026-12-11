import { describe, expect, test } from 'vitest'
import { highlightRect, isInViewport, placePopover } from './popover_position'

const viewport = { width: 1000, height: 800 }
const popover = { width: 300, height: 150 }

describe('placePopover', () => {
  test('goes under the anchor, centered on it', () => {
    const anchor = { top: 100, left: 400, width: 100, height: 30 }

    expect(placePopover(anchor, popover, viewport)).toEqual({ top: 140, left: 300, placement: 'bottom' })
  })

  test('goes above when there is no room under', () => {
    const anchor = { top: 700, left: 400, width: 100, height: 30 }

    expect(placePopover(anchor, popover, viewport)).toEqual({ top: 540, left: 300, placement: 'top' })
  })

  test('goes to the right of an anchor as tall as the screen', () => {
    const anchor = { top: 0, left: 0, width: 200, height: 800 }

    expect(placePopover(anchor, popover, viewport)).toMatchObject({ left: 210, placement: 'right' })
  })

  test('goes to the left when only that side has room', () => {
    const anchor = { top: 0, left: 600, width: 400, height: 800 }

    expect(placePopover(anchor, popover, viewport)).toMatchObject({ left: 290, placement: 'left' })
  })

  test('stays inside the viewport next to an anchor in a corner', () => {
    const anchor = { top: 10, left: 0, width: 40, height: 30 }

    expect(placePopover(anchor, popover, viewport)).toEqual({ top: 50, left: 8, placement: 'bottom' })
  })

  test('is centered without an anchor', () => {
    expect(placePopover(null, popover, viewport)).toEqual({ top: 325, left: 350, placement: 'center' })
  })

  test('is centered when the anchor is out of the screen or has no size', () => {
    expect(placePopover({ top: 900, left: 0, width: 10, height: 10 }, popover, viewport).placement).toBe(
      'center'
    )
    expect(placePopover({ top: 10, left: 10, width: 0, height: 0 }, popover, viewport).placement).toBe(
      'center'
    )
  })

  test('is centered when no side has room', () => {
    const anchor = { top: 0, left: 0, width: 1000, height: 800 }

    expect(placePopover(anchor, popover, viewport).placement).toBe('center')
  })

  test('keeps the margin on a screen smaller than the popover', () => {
    const position = placePopover(null, popover, { width: 200, height: 100 })

    expect(position).toEqual({ top: 8, left: 8, placement: 'center' })
  })

  test('takes the gap and the margin asked for', () => {
    const anchor = { top: 100, left: 0, width: 100, height: 30 }

    expect(placePopover(anchor, popover, viewport, { gap: 20, margin: 16 })).toEqual({
      top: 150,
      left: 16,
      placement: 'bottom',
    })
  })
})

test('tells whether a rectangle shows in the viewport', () => {
  expect(isInViewport({ top: 790, left: 990, width: 50, height: 50 }, viewport)).toBe(true)
  expect(isInViewport({ top: -60, left: 0, width: 50, height: 50 }, viewport)).toBe(false)
})

test('grows the highlight around the anchor', () => {
  expect(highlightRect({ top: 10, left: 20, width: 100, height: 30 })).toEqual({
    top: 6,
    left: 16,
    width: 108,
    height: 38,
  })
})
