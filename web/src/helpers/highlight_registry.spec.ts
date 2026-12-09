import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { releaseHighlights, setHighlight } from './highlight_registry'

class FakeHighlight {
  readonly ranges: Range[]
  constructor(...ranges: Range[]) {
    this.ranges = ranges
  }
}

let registry: Map<string, FakeHighlight>

beforeEach(() => {
  registry = new Map()
  vi.stubGlobal('CSS', { highlights: registry })
  vi.stubGlobal('Highlight', FakeHighlight)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const range = () => document.createRange()

test('shows the ranges of every owner under a name', () => {
  const [mine, theirs] = [Symbol('a'), Symbol('b')]
  const [first, second] = [range(), range()]

  setHighlight('test-union', mine, [first])
  setHighlight('test-union', theirs, [second])

  expect(registry.get('test-union')?.ranges).toEqual([first, second])
  releaseHighlights(mine)
  releaseHighlights(theirs)
})

test("keeps another owner's ranges when one owner sets none", () => {
  const [mine, theirs] = [Symbol('a'), Symbol('b')]
  const first = range()
  setHighlight('test-empty', mine, [first])

  setHighlight('test-empty', theirs, [])

  expect(registry.get('test-empty')?.ranges).toEqual([first])
  releaseHighlights(mine)
})

test("releases only the owner's ranges", () => {
  const [mine, theirs] = [Symbol('a'), Symbol('b')]
  const kept = range()
  setHighlight('test-release', mine, [range()])
  setHighlight('test-release', theirs, [kept])

  releaseHighlights(mine)

  expect(registry.get('test-release')?.ranges).toEqual([kept])
  releaseHighlights(theirs)
})

test('deletes a name once no owner marks anything', () => {
  const mine = Symbol('a')
  setHighlight('test-delete', mine, [range()])

  releaseHighlights(mine)

  expect(registry.has('test-delete')).toBe(false)
})

test('keeps track of ranges without the Custom Highlight API', () => {
  vi.unstubAllGlobals()
  const mine = Symbol('a')

  expect(() => setHighlight('test-unsupported', mine, [range()])).not.toThrow()
  releaseHighlights(mine)
})
