import { expect, test } from 'vitest'
import { promptPlacement } from './assistant_placement'

const box = { top: 100, left: 50, width: 600, height: 500 }
const panel = { width: 320, height: 260 }

test('sits under the end of the passage, aligned with its start', () => {
  const placement = promptPlacement({
    box,
    panel,
    start: { top: 140, left: 90 },
    end: { bottom: 180, left: 200 },
  })

  expect(placement).toEqual({ left: 40, top: 84 })
})

test('goes above the start of the passage when there is no room under it', () => {
  const placement = promptPlacement({
    box,
    panel,
    start: { top: 480, left: 90 },
    end: { bottom: 520, left: 200 },
  })

  expect(placement).toEqual({ left: 40, bottom: 124 })
})

test('stays under the passage when there is no room above either', () => {
  const small = { ...box, height: 300 }

  const placement = promptPlacement({
    box: small,
    panel,
    start: { top: 200, left: 90 },
    end: { bottom: 300, left: 90 },
  })

  expect(placement).toEqual({ left: 40, top: 204 })
})

test('stays inside the box sideways', () => {
  const right = promptPlacement({
    box,
    panel,
    start: { top: 140, left: 640 },
    end: { bottom: 180, left: 640 },
  })
  const left = promptPlacement({ box, panel, start: { top: 140, left: 10 }, end: { bottom: 180, left: 10 } })
  const narrow = promptPlacement({
    box: { ...box, width: 200 },
    panel,
    start: { top: 140, left: 90 },
    end: { bottom: 180, left: 90 },
  })

  expect(right.left).toBe(280)
  expect(left.left).toBe(0)
  expect(narrow.left).toBe(0)
})
