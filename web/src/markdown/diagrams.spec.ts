// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns.
import { expect, test, vi } from 'vitest'
import { cachedDiagram, renderDiagram } from './diagrams'

const render = vi.fn(async (id: string) => ({
  svg: `<svg id="${id}"><style>#${id} .node{fill:red}</style>\n<g class="node"></g></svg>`,
}))

vi.mock('mermaid', () => ({ default: { initialize: vi.fn(), render: (id: string) => render(id) } }))

test('renders a diagram once, then serves it from the cache', async () => {
  const svg = await renderDiagram('graph TD\n  A --> B')
  expect(svg).toContain('<g class="node">')
  expect(render).toHaveBeenCalledTimes(1)

  expect(cachedDiagram('graph TD\n  A --> B')).not.toBeNull()
  await renderDiagram('graph TD\n  A --> B')
  expect(render).toHaveBeenCalledTimes(1)
})

test('gives each copy of a cached diagram its own id, styles included', async () => {
  const first = await renderDiagram('graph LR\n  C --> D')
  const second = cachedDiagram('graph LR\n  C --> D') ?? ''

  const idOf = (svg: string) => /<svg id="([^"]+)"/.exec(svg)?.[1]
  expect(idOf(second)).not.toBe(idOf(first))
  expect(second).toContain(`#${idOf(second)} .node`)
  expect(second).not.toContain(`${idOf(first)}`)
})

test('knows nothing of a diagram never drawn', () => {
  expect(cachedDiagram('graph TD\n  X')).toBeNull()
})
