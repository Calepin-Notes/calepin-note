import { describe, expect, test } from 'vitest'
import { entityFieldLimits } from '@calepin/shared'
import { freesItsName, intermediateTagName, waitsForItself, type PendingTagName } from './tag_renames'

const tag = (id: string, held: string | null, wanted: string | null, pending = true): PendingTagName => ({
  id,
  held,
  wanted,
  pending,
})

describe('freesItsName', () => {
  test('is true for a pending rename or deletion', () => {
    expect(freesItsName(tag('t1', 'a', 'b'))).toBe(true)
    expect(freesItsName(tag('t1', 'a', null))).toBe(true)
  })

  test('is false when nothing is pending or only the case changes', () => {
    expect(freesItsName(tag('t1', 'a', 'b', false))).toBe(false)
    expect(freesItsName(tag('t1', 'a', 'A'))).toBe(false)
    expect(freesItsName(tag('t1', null, 'b'))).toBe(false)
  })
})

describe('waitsForItself', () => {
  test('finds a swap and a longer circle', () => {
    expect(waitsForItself('t1', [tag('t1', 'a', 'B'), tag('t2', 'b', 'a')])).toBe(true)
    expect(waitsForItself('t1', [tag('t1', 'a', 'b'), tag('t2', 'b', 'c'), tag('t3', 'c', 'a')])).toBe(true)
  })

  test('is false when the chain ends on a free name, a deletion or a kept name', () => {
    expect(waitsForItself('t1', [tag('t1', 'a', 'b'), tag('t2', 'b', 'c')])).toBe(false)
    expect(waitsForItself('t1', [tag('t1', 'a', 'b'), tag('t2', 'b', null)])).toBe(false)
    expect(waitsForItself('t1', [tag('t1', 'a', 'b'), tag('t2', 'b', 'b')])).toBe(false)
    expect(waitsForItself('missing', [])).toBe(false)
  })

  test('is false, and ends, for a tag waiting on a circle it is not part of', () => {
    const tags = [tag('t0', 'z', 'a'), tag('t1', 'a', 'b'), tag('t2', 'b', 'a')]

    expect(waitsForItself('t0', tags)).toBe(false)
  })
})

test('an intermediate name is unique and fits the limit', () => {
  const id = '01993b5e-7a40-7000-8000-000000000001'

  expect(intermediateTagName('Work', () => id)).toBe(`Work (${id})`)
  expect(intermediateTagName('x'.repeat(200)).length).toBeLessThanOrEqual(entityFieldLimits.tagName)
})
